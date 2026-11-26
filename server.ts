import 'dotenv/config';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import { and, desc, eq } from 'drizzle-orm';
import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  CAFE_LOCATIONS,
  COFFEE_CATALOG,
  ORIGIN_STORIES,
  type CoffeeProduct,
} from './src/data/coffeeData.ts';
import { db } from './src/db/index.ts';
import {
  orderItems,
  orders,
  productStock,
  subscribers,
  tastings,
} from './src/db/schema.ts';
import { getOrCreateUser } from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

interface OrderLineRequest {
  productId: string;
  sizeId: string;
  prepId: string;
  addOnIds?: string[];
  quantity: number;
}

interface VerifiedOrderItem {
  productId: string;
  productName: string;
  image: string;
  sizeLabel: string;
  prepLabel: string;
  addOnLabels: string[];
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MENU_SUMMARY = COFFEE_CATALOG.map(
  (p) =>
    `- ${p.name} (${p.category}, ${p.origin} — ${p.region}, $${p.basePrice.toFixed(
      2
    )}, ${p.roastLabel}, notes: ${p.tastingNotes.join(', ')}; brew spec: ${p.brewSpec.dose} / ${
      p.brewSpec.water
    } at ${p.brewSpec.temp})`
).join('\n');

const LOCATIONS_SUMMARY = CAFE_LOCATIONS.map(
  (l) => `- ${l.name}: ${l.address} (${l.hoursWeekday}; ${l.hoursWeekend})`
).join('\n');

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function generateCode(prefix: string): string {
  const num = crypto.randomInt(1000, 9999);
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `${prefix}-${num}${suffix}`;
}

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || key === 'MY_STRIPE_SECRET_KEY') return null;
  return new Stripe(key);
}

function getStripePublishableKey(): string {
  const pubKey = process.env.STRIPE_PUBLISHABLE_KEY?.trim() || '';
  return pubKey && pubKey !== 'MY_STRIPE_PUBLISHABLE_KEY' ? pubKey : '';
}

function getRazorpayClient(): { client: Razorpay; keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (
    !keyId ||
    !keySecret ||
    keyId === 'MY_RAZORPAY_KEY_ID' ||
    keySecret === 'MY_RAZORPAY_KEY_SECRET'
  ) {
    return null;
  }
  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
  };
}

function getRazorpayCurrency(): string {
  const raw = (process.env.RAZORPAY_CURRENCY || 'USD').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(raw) ? raw : 'USD';
}

function computeRazorpayAmount(totalCents: number, currency: string): number {
  return currency === 'INR' ? totalCents * 84 : totalCents;
}

function formatOrderResponse(
  orderRow: typeof orders.$inferSelect,
  itemRows: (typeof orderItems.$inferSelect)[]
) {
  return {
    orderNumber: orderRow.orderNumber,
    createdAt: orderRow.createdAt.toISOString(),
    status: orderRow.status as
      | 'Roasting'
      | 'Preparing'
      | 'Pulling Shot'
      | 'Ready for Pickup'
      | 'Out for Courier'
      | 'Completed',
    fulfillment: orderRow.fulfillment as 'pickup' | 'delivery',
    locationName: orderRow.locationName,
    pickupSlot: orderRow.pickupSlot ?? undefined,
    customerFirstName: orderRow.customerFirstName,
    paymentMethod: (orderRow.paymentMethod || 'counter') as 'stripe' | 'razorpay' | 'counter',
    paymentStatus: (orderRow.paymentStatus || 'pay_at_counter') as
      | 'pending'
      | 'paid'
      | 'failed'
      | 'pay_at_counter',
    paymentReference: orderRow.paymentReference ?? undefined,
    subtotal: Number((orderRow.subtotalCents / 100).toFixed(2)),
    deliveryFee: Number((orderRow.deliveryFeeCents / 100).toFixed(2)),
    tax: Number((orderRow.taxCents / 100).toFixed(2)),
    total: Number((orderRow.totalCents / 100).toFixed(2)),
    items: itemRows.map((it) => ({
      productId: it.productId,
      productName: it.productName,
      image: it.image,
      sizeLabel: it.sizeLabel,
      prepLabel: it.prepLabel,
      addOnLabels: it.addOnLabels,
      unitPrice: Number((it.unitPriceCents / 100).toFixed(2)),
      quantity: it.quantity,
      lineTotal: Number((it.lineTotalCents / 100).toFixed(2)),
    })),
  };
}

function handleGeminiError(err: unknown, res: express.Response) {
  console.error('Gemini API error:', err);
  const raw = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(raw)) {
    return res.status(502).json({
      error:
        'Gemini API key could not be verified. Check Settings > Secrets for GEMINI_API_KEY.',
    });
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return res.status(429).json({
      error: 'AI request quota temporarily reached. Please wait a moment and try again.',
    });
  }
  return res.status(502).json({
    error: 'Unable to reach the AI Barista service right now. Please try again.',
  });
}

async function startServer() {
  const app = express();

  app.post(
    '/api/payments/stripe/webhook',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      const sig = req.headers['stripe-signature'];
      if (!stripe || !webhookSecret || typeof sig !== 'string') {
        return res.status(400).send('Webhook not configured');
      }

      try {
        const event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
        if (event.type === 'payment_intent.succeeded') {
          const pi = event.data.object as Stripe.PaymentIntent;
          await db
            .update(orders)
            .set({ paymentStatus: 'paid', paymentReference: pi.id })
            .where(eq(orders.paymentProviderOrderId, pi.id));
        } else if (event.type === 'payment_intent.payment_failed') {
          const pi = event.data.object as Stripe.PaymentIntent;
          await db
            .update(orders)
            .set({ paymentStatus: 'failed' })
            .where(eq(orders.paymentProviderOrderId, pi.id));
        }
        return res.json({ received: true });
      } catch (err) {
        console.error('Stripe webhook verification failed:', err);
        return res.status(400).send('Webhook signature verification failed');
      }
    }
  );

  app.post(
    '/api/payments/razorpay/webhook',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
      const sig = req.headers['x-razorpay-signature'];
      if (
        !webhookSecret ||
        webhookSecret === 'MY_RAZORPAY_WEBHOOK_SECRET' ||
        typeof sig !== 'string' ||
        !Buffer.isBuffer(req.body)
      ) {
        return res.status(400).send('Razorpay webhook not configured');
      }

      const expectedSig = crypto
        .createHmac('sha256', webhookSecret)
        .update(req.body)
        .digest('hex');

      const sigBuf = Buffer.from(sig, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return res.status(400).send('Invalid Razorpay webhook signature');
      }

      try {
        const event = JSON.parse(req.body.toString('utf8')) as {
          event?: string;
          payload?: {
            payment?: { entity?: { id?: string; order_id?: string; status?: string } };
            order?: { entity?: { id?: string } };
          };
        };

        const paymentEntity = event.payload?.payment?.entity;
        const rzpOrderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
        const rzpPaymentId = paymentEntity?.id;

        if (rzpOrderId && (event.event === 'payment.captured' || event.event === 'order.paid')) {
          await db
            .update(orders)
            .set({
              paymentMethod: 'razorpay',
              paymentStatus: 'paid',
              ...(rzpPaymentId ? { paymentReference: rzpPaymentId } : {}),
            })
            .where(eq(orders.paymentProviderOrderId, rzpOrderId));
        } else if (rzpOrderId && event.event === 'payment.failed') {
          await db
            .update(orders)
            .set({ paymentStatus: 'failed' })
            .where(
              and(
                eq(orders.paymentProviderOrderId, rzpOrderId),
                eq(orders.paymentStatus, 'pending')
              )
            );
        }

        return res.json({ received: true });
      } catch (err) {
        console.error('Razorpay webhook processing failed:', err);
        return res.status(400).send('Malformed Razorpay webhook payload');
      }
    }
  );

  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/payments/config', (_req, res) => {
    const validStripePub = getStripePublishableKey();
    const stripeReady = Boolean(getStripeClient() && validStripePub);
    const razorpayReady = Boolean(getRazorpayClient());
    const rzpCurrency = getRazorpayCurrency();

    res.json({
      stripeEnabled: stripeReady,
      stripePublishableKey: stripeReady ? validStripePub : '',
      razorpayEnabled: razorpayReady,
      razorpayCurrency: rzpCurrency,
    });
  });

  app.get('/api/menu', async (_req, res) => {
    const stockMap: Record<string, number> = {};
    try {
      const rows = await db.select().from(productStock);
      for (const row of rows) {
        stockMap[row.productId] = row.stockCount;
      }
    } catch (error) {
      console.error('Catalog stock read fallback:', error);
    }

    const products = COFFEE_CATALOG.map((product) => ({
      ...product,
      stockCount: stockMap[product.id] ?? product.initialStock,
    }));

    res.json({
      products,
      origins: ORIGIN_STORIES,
      locations: CAFE_LOCATIONS,
    });
  });

  app.get('/api/my/orders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const userOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.userId, dbUser.id))
        .orderBy(desc(orders.createdAt))
        .limit(15);

      const formatted = await Promise.all(
        userOrders.map(async (ord) => {
          const items = await db
            .select()
            .from(orderItems)
            .where(eq(orderItems.orderId, ord.id));
          return formatOrderResponse(ord, items);
        })
      );

      return res.json({ orders: formatted });
    } catch (error: unknown) {
      console.error('Failed to load user orders:', error);
      return res.status(500).json({ error: 'Unable to load your orders right now.' });
    }
  });

  app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid order payload.' });
    }

    const fulfillment = body.fulfillment === 'delivery' ? 'delivery' : 'pickup';
    const paymentMethod =
      body.paymentMethod === 'stripe'
        ? 'stripe'
        : body.paymentMethod === 'razorpay'
        ? 'razorpay'
        : 'counter';
    const customerName = sanitizeText(body.customerName, 80);
    const phone = sanitizeText(body.phone, 30);
    const address = sanitizeText(body.address, 140);
    const postalCode = sanitizeText(body.postalCode, 16);
    const pickupSlot = sanitizeText(body.pickupSlot, 40) || 'In 15 minutes';
    const locationId = sanitizeText(body.locationId, 32) || CAFE_LOCATIONS[0].id;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (paymentMethod === 'stripe' && (!getStripeClient() || !getStripePublishableKey())) {
      return res.status(503).json({
        error:
          'Stripe checkout requires STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY in Settings > Secrets.',
      });
    }
    if (paymentMethod === 'razorpay' && !getRazorpayClient()) {
      return res.status(503).json({
        error:
          'Razorpay checkout requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets.',
      });
    }

    if (!customerName || customerName.length < 2) {
      return res.status(400).json({ error: 'Please provide your full name.' });
    }
    if (!phone || phone.replace(/\D/g, '').length < 7) {
      return res.status(400).json({ error: 'Please provide a valid mobile phone number.' });
    }
    if (fulfillment === 'delivery' && (!address || !postalCode)) {
      return res
        .status(400)
        .json({ error: 'Street address and postal code are required for delivery.' });
    }
    if (rawItems.length === 0 || rawItems.length > 25) {
      return res
        .status(400)
        .json({ error: 'Order must contain between 1 and 25 line items.' });
    }

    const location =
      CAFE_LOCATIONS.find((l) => l.id === locationId) ?? CAFE_LOCATIONS[0];

    const verifiedItems: VerifiedOrderItem[] = [];
    const stockDeductions: Record<string, number> = {};

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        return res.status(400).json({ error: 'Malformed item in bag.' });
      }
      const line = rawItem as Partial<OrderLineRequest>;
      const productId = sanitizeText(line.productId, 64);
      const sizeId = sanitizeText(line.sizeId, 40);
      const prepId = sanitizeText(line.prepId, 40);
      const qty = typeof line.quantity === 'number' ? Math.floor(line.quantity) : 0;

      if (qty < 1 || qty > 20) {
        return res.status(400).json({ error: 'Item quantity must be between 1 and 20.' });
      }

      const product: CoffeeProduct | undefined = COFFEE_CATALOG.find(
        (p) => p.id === productId
      );
      if (!product) {
        return res.status(400).json({ error: 'One or more menu items are unavailable.' });
      }

      const sizeOpt =
        product.sizeOptions.find((s) => s.id === sizeId) ?? product.sizeOptions[0];
      const prepOpt =
        product.prepOptions.find((p) => p.id === prepId) ?? product.prepOptions[0];

      const requestedAddOnIds = Array.isArray(line.addOnIds)
        ? line.addOnIds.filter((id): id is string => typeof id === 'string')
        : [];
      const matchedAddOns = product.addOns.filter((a) =>
        requestedAddOnIds.includes(a.id)
      );

      const addOnTotal = matchedAddOns.reduce((sum, a) => sum + a.price, 0);
      const unitPrice = Number(
        (product.basePrice + sizeOpt.priceDelta + addOnTotal).toFixed(2)
      );
      const lineTotal = Number((unitPrice * qty).toFixed(2));

      stockDeductions[product.id] = (stockDeductions[product.id] ?? 0) + qty;

      verifiedItems.push({
        productId: product.id,
        productName: product.name,
        image: product.image,
        sizeLabel: sizeOpt.label,
        prepLabel: prepOpt.label,
        addOnLabels: matchedAddOns.map((a) => a.label),
        unitPrice,
        quantity: qty,
        lineTotal,
      });
    }

    const subtotal = Number(
      verifiedItems.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)
    );
    const deliveryFee = fulfillment === 'delivery' && subtotal < 45 ? 4.5 : 0;
    const tax = Number((subtotal * 0.08625).toFixed(2));
    const total = Number((subtotal + deliveryFee + tax).toFixed(2));

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );

      const created = await db.transaction(async (tx) => {
        for (const [prodId, count] of Object.entries(stockDeductions)) {
          const catalogItem = COFFEE_CATALOG.find((p) => p.id === prodId)!;
          const existingStock = await tx
            .select()
            .from(productStock)
            .where(eq(productStock.productId, prodId));

          const available =
            existingStock.length > 0
              ? existingStock[0].stockCount
              : catalogItem.initialStock;

          if (count > available) {
            throw new Error(
              `STOCK_LOW:Only ${available} remaining in stock for ${catalogItem.name}.`
            );
          }

          const nextStock = Math.max(0, available - count);
          await tx
            .insert(productStock)
            .values({
              productId: prodId,
              stockCount: nextStock,
            })
            .onConflictDoUpdate({
              target: productStock.productId,
              set: {
                stockCount: nextStock,
                updatedAt: new Date(),
              },
            });
        }

        const [insertedOrder] = await tx
          .insert(orders)
          .values({
            orderNumber: generateCode('GW'),
            userId: dbUser.id,
            status: 'Roasting',
            fulfillment,
            locationName: location.name,
            pickupSlot: fulfillment === 'pickup' ? pickupSlot : null,
            customerFirstName: customerName.split(/\s+/)[0] || customerName,
            paymentMethod,
            paymentStatus: paymentMethod === 'counter' ? 'pay_at_counter' : 'pending',
            subtotalCents: Math.round(subtotal * 100),
            deliveryFeeCents: Math.round(deliveryFee * 100),
            taxCents: Math.round(tax * 100),
            totalCents: Math.round(total * 100),
          })
          .returning();

        const insertedItems = await tx
          .insert(orderItems)
          .values(
            verifiedItems.map((it) => ({
              orderId: insertedOrder.id,
              productId: it.productId,
              productName: it.productName,
              image: it.image,
              sizeLabel: it.sizeLabel,
              prepLabel: it.prepLabel,
              addOnLabels: it.addOnLabels,
              unitPriceCents: Math.round(it.unitPrice * 100),
              quantity: it.quantity,
              lineTotalCents: Math.round(it.lineTotal * 100),
            }))
          )
          .returning();

        return formatOrderResponse(insertedOrder, insertedItems);
      });

      return res.status(201).json({ order: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.startsWith('STOCK_LOW:')) {
        return res.status(409).json({ error: msg.slice('STOCK_LOW:'.length) });
      }
      console.error('Order persistence failed:', error);
      return res.status(500).json({ error: 'Unable to submit order right now.' });
    }
  });

  app.post('/api/payments/stripe/create-intent', requireAuth, async (req: AuthRequest, res) => {
    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(503).json({
        error: 'Stripe is not configured. Add STRIPE_SECRET_KEY in Settings > Secrets.',
      });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const orderNumber = sanitizeText(body?.orderNumber, 24).toUpperCase();
    if (!orderNumber) {
      return res.status(400).json({ error: 'Order number is required.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const found = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, dbUser.id)));

      if (found.length === 0) {
        return res.status(404).json({ error: 'Order not found for your account.' });
      }
      const orderRow = found[0];
      if (orderRow.paymentStatus === 'paid') {
        return res.status(409).json({ error: 'This order is already paid.' });
      }

      const paymentIntent = await stripe.paymentIntents.create({
        amount: orderRow.totalCents,
        currency: 'usd',
        automatic_payment_methods: { enabled: true },
        metadata: {
          orderNumber: orderRow.orderNumber,
          userId: String(dbUser.id),
        },
      });

      await db
        .update(orders)
        .set({
          paymentMethod: 'stripe',
          paymentStatus: 'pending',
          paymentProviderOrderId: paymentIntent.id,
        })
        .where(and(eq(orders.id, orderRow.id), eq(orders.userId, dbUser.id)));

      return res.json({
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
      });
    } catch (error) {
      console.error('Stripe PaymentIntent creation failed:', error);
      return res.status(502).json({ error: 'Unable to initialize Stripe payment right now.' });
    }
  });

  app.post('/api/payments/stripe/confirm', requireAuth, async (req: AuthRequest, res) => {
    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe is not configured.' });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const orderNumber = sanitizeText(body?.orderNumber, 24).toUpperCase();
    const paymentIntentId = sanitizeText(body?.paymentIntentId, 120);
    if (!orderNumber || !paymentIntentId) {
      return res.status(400).json({ error: 'Order number and paymentIntentId are required.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const found = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, dbUser.id)));

      if (found.length === 0) {
        return res.status(404).json({ error: 'Order not found for your account.' });
      }
      const orderRow = found[0];
      if (orderRow.paymentProviderOrderId !== paymentIntentId) {
        return res.status(400).json({ error: 'Payment session does not match this order.' });
      }

      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (
        pi.status !== 'succeeded' ||
        pi.amount_received < orderRow.totalCents ||
        pi.metadata?.orderNumber !== orderRow.orderNumber
      ) {
        return res.status(402).json({ error: `Stripe payment status is ${pi.status}.` });
      }

      const [updated] = await db
        .update(orders)
        .set({
          paymentMethod: 'stripe',
          paymentStatus: 'paid',
          paymentReference: pi.id,
        })
        .where(and(eq(orders.id, orderRow.id), eq(orders.userId, dbUser.id)))
        .returning();

      const items = await db
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, updated.id));

      return res.json({ order: formatOrderResponse(updated, items) });
    } catch (error) {
      console.error('Stripe payment confirmation failed:', error);
      return res.status(502).json({ error: 'Unable to verify Stripe payment.' });
    }
  });

  app.post('/api/payments/razorpay/create-order', requireAuth, async (req: AuthRequest, res) => {
    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({
        error: 'Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets.',
      });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const orderNumber = sanitizeText(body?.orderNumber, 24).toUpperCase();
    if (!orderNumber) {
      return res.status(400).json({ error: 'Order number is required.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const found = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, dbUser.id)));

      if (found.length === 0) {
        return res.status(404).json({ error: 'Order not found for your account.' });
      }
      const orderRow = found[0];
      if (orderRow.paymentStatus === 'paid') {
        return res.status(409).json({ error: 'This order is already paid.' });
      }

      const currency = getRazorpayCurrency();
      const amount = computeRazorpayAmount(orderRow.totalCents, currency);

      const rzpOrder = await rzp.client.orders.create({
        amount,
        currency,
        receipt: orderRow.orderNumber,
        notes: {
          orderNumber: orderRow.orderNumber,
          userId: String(dbUser.id),
        },
      });

      await db
        .update(orders)
        .set({
          paymentMethod: 'razorpay',
          paymentStatus: 'pending',
          paymentProviderOrderId: rzpOrder.id,
        })
        .where(and(eq(orders.id, orderRow.id), eq(orders.userId, dbUser.id)));

      return res.json({
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: rzp.keyId,
      });
    } catch (error) {
      console.error('Razorpay order creation failed:', error);
      return res.status(502).json({ error: 'Unable to initialize Razorpay checkout right now.' });
    }
  });

  app.post('/api/payments/razorpay/verify', requireAuth, async (req: AuthRequest, res) => {
    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({ error: 'Razorpay is not configured.' });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const orderNumber = sanitizeText(body?.orderNumber, 24).toUpperCase();
    const razorpayOrderId = sanitizeText(body?.razorpayOrderId, 120);
    const razorpayPaymentId = sanitizeText(body?.razorpayPaymentId, 120);
    const razorpaySignature = sanitizeText(body?.razorpaySignature, 160);

    if (!orderNumber || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ error: 'Missing Razorpay payment verification fields.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const found = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, dbUser.id)));

      if (found.length === 0) {
        return res.status(404).json({ error: 'Order not found for your account.' });
      }
      const orderRow = found[0];

      if (orderRow.paymentStatus === 'paid') {
        if (orderRow.paymentReference === razorpayPaymentId) {
          const items = await db
            .select()
            .from(orderItems)
            .where(eq(orderItems.orderId, orderRow.id));
          return res.json({ order: formatOrderResponse(orderRow, items) });
        }
        return res.status(409).json({ error: 'This order has already been paid.' });
      }

      if (orderRow.paymentProviderOrderId !== razorpayOrderId) {
        return res.status(400).json({ error: 'Razorpay order ID does not match this order.' });
      }

      const expectedSig = crypto
        .createHmac('sha256', rzp.keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return res.status(400).json({ error: 'Invalid Razorpay payment signature.' });
      }

      // Server-to-server Razorpay payment check for defense-in-depth
      const currency = getRazorpayCurrency();
      const expectedAmount = computeRazorpayAmount(orderRow.totalCents, currency);
      const paymentDetails = await rzp.client.payments.fetch(razorpayPaymentId);

      if (
        paymentDetails.order_id !== razorpayOrderId ||
        Number(paymentDetails.amount) < expectedAmount ||
        String(paymentDetails.currency || '').toUpperCase() !== currency
      ) {
        return res.status(402).json({
          error: 'Razorpay payment details did not match the order total or currency.',
        });
      }

      if (paymentDetails.status === 'authorized') {
        await rzp.client.payments.capture(razorpayPaymentId, expectedAmount, currency);
      } else if (paymentDetails.status !== 'captured') {
        return res.status(402).json({
          error: `Razorpay payment status is ${paymentDetails.status}.`,
        });
      }

      const [updated] = await db
        .update(orders)
        .set({
          paymentMethod: 'razorpay',
          paymentStatus: 'paid',
          paymentReference: razorpayPaymentId,
        })
        .where(and(eq(orders.id, orderRow.id), eq(orders.userId, dbUser.id)))
        .returning();

      const items = await db
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, updated.id));

      return res.json({ order: formatOrderResponse(updated, items) });
    } catch (error) {
      console.error('Razorpay verification failed:', error);
      return res.status(502).json({ error: 'Unable to verify Razorpay payment.' });
    }
  });

  app.get('/api/orders/:orderNumber', requireAuth, async (req: AuthRequest, res) => {
    const code = sanitizeText(req.params.orderNumber, 24).toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'Order number is required.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const found = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, code), eq(orders.userId, dbUser.id)));

      if (found.length === 0) {
        return res.status(404).json({ error: `Order ${code} was not found for your account.` });
      }

      const items = await db
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, found[0].id));

      return res.json({ order: formatOrderResponse(found[0], items) });
    } catch (error) {
      console.error('Failed to look up order:', error);
      return res.status(500).json({ error: 'Unable to look up order right now.' });
    }
  });

  app.post(
    '/api/orders/:orderNumber/advance',
    requireAuth,
    async (req: AuthRequest, res) => {
      const code = sanitizeText(req.params.orderNumber, 24).toUpperCase();
      if (!code) {
        return res.status(400).json({ error: 'Order number is required.' });
      }

      try {
        const dbUser = await getOrCreateUser(
          req.user!.uid,
          req.user!.email || '',
          req.user!.name
        );
        const found = await db
          .select()
          .from(orders)
          .where(and(eq(orders.orderNumber, code), eq(orders.userId, dbUser.id)));

        if (found.length === 0) {
          return res.status(404).json({ error: `Order ${code} was not found.` });
        }

        const current = found[0];
        let nextStatus = current.status;
        if (current.status === 'Roasting' || current.status === 'Preparing') {
          nextStatus = 'Pulling Shot';
        } else if (current.status === 'Pulling Shot') {
          nextStatus =
            current.fulfillment === 'pickup' ? 'Ready for Pickup' : 'Out for Courier';
        } else if (
          current.status === 'Ready for Pickup' ||
          current.status === 'Out for Courier'
        ) {
          nextStatus = 'Completed';
        }

        const [updated] = await db
          .update(orders)
          .set({ status: nextStatus })
          .where(and(eq(orders.id, current.id), eq(orders.userId, dbUser.id)))
          .returning();

        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, updated.id));

        return res.json({ order: formatOrderResponse(updated, items) });
      } catch (error) {
        console.error('Failed to advance order:', error);
        return res.status(500).json({ error: 'Unable to update order status.' });
      }
    }
  );

  app.get('/api/my/tastings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || '',
        req.user!.name
      );
      const rows = await db
        .select()
        .from(tastings)
        .where(eq(tastings.userId, dbUser.id))
        .orderBy(desc(tastings.createdAt))
        .limit(10);

      return res.json({
        upcoming: rows.map((t) => ({
          confirmationCode: t.confirmationCode,
          guestName: t.guestName,
          locationName: t.locationName,
          date: t.date,
          timeSlot: t.timeSlot,
          partySize: t.partySize,
          sessionType: t.sessionType,
        })),
      });
    } catch (error) {
      console.error('Failed to load user tastings:', error);
      return res.status(500).json({ error: 'Unable to load your reservations.' });
    }
  });

  app.post('/api/tastings', requireAuth, async (req: AuthRequest, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid reservation request.' });
    }

    const guestName = sanitizeText(body.guestName, 80);
    const guestEmail = sanitizeText(body.guestEmail, 160).toLowerCase();
    const locationId = sanitizeText(body.locationId, 32) || CAFE_LOCATIONS[0].id;
    const date = sanitizeText(body.date, 20);
    const timeSlot = sanitizeText(body.timeSlot, 32);
    const sessionType =
      sanitizeText(body.sessionType, 60) || 'Single-Origin Pour-Over Flight';
    const notes = sanitizeText(body.notes, 240);
    const partySize =
      typeof body.partySize === 'number' ? Math.floor(body.partySize) : 0;

    if (!guestName || guestName.length < 2) {
      return res.status(400).json({ error: 'Please enter your name.' });
    }
    if (!isValidEmail(guestEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Please select a valid tasting date.' });
    }
    if (!timeSlot) {
      return res.status(400).json({ error: 'Please select a time slot.' });
    }
    if (partySize < 1 || partySize > 6) {
      return res
        .status(400)
        .json({ error: 'Tasting bar seats accommodate 1 to 6 guests.' });
    }

    const location =
      CAFE_LOCATIONS.find((l) => l.id === locationId) ?? CAFE_LOCATIONS[0];

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || guestEmail,
        req.user!.name
      );

      const [reservation] = await db
        .insert(tastings)
        .values({
          confirmationCode: generateCode('TB'),
          userId: dbUser.id,
          guestName,
          guestEmail,
          locationId: location.id,
          locationName: location.name,
          date,
          timeSlot,
          partySize,
          sessionType,
          notes,
        })
        .returning();

      return res.status(201).json({
        reservation: {
          confirmationCode: reservation.confirmationCode,
          guestName: reservation.guestName,
          locationName: reservation.locationName,
          date: reservation.date,
          timeSlot: reservation.timeSlot,
          partySize: reservation.partySize,
          sessionType: reservation.sessionType,
        },
      });
    } catch (error) {
      console.error('Failed to book tasting:', error);
      return res.status(500).json({ error: 'Unable to confirm tasting seat right now.' });
    }
  });

  app.post('/api/newsletter', requireAuth, async (req: AuthRequest, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const email = sanitizeText(body?.email || req.user?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || email,
        req.user!.name
      );
      await db
        .insert(subscribers)
        .values({
          userId: dbUser.id,
          email,
        })
        .onConflictDoNothing();

      return res.status(201).json({
        subscribed: true,
        message: 'You are on the Roaster Dispatch list for fresh micro-lot releases.',
      });
    } catch (error) {
      console.error('Newsletter subscribe failed:', error);
      return res.status(500).json({ error: 'Unable to update newsletter preference.' });
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets.',
      });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const speedMode = body?.speedMode === 'fast' ? 'fast' : 'balanced';

    const cleanMessages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'model'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' ||
            (m as { role?: unknown }).role === 'model') &&
          typeof (m as { text?: unknown }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0
      )
      .slice(-16)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 1500),
      }));

    if (cleanMessages.length === 0 || cleanMessages[cleanMessages.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'Please enter a question for the Barista.' });
    }

    const modelName =
      speedMode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

    const systemInstruction = `You are the Head Roaster & Barista Concierge at Groundwork Coffee in San Francisco.
Keep replies warm, concise (2-4 sentences or short clear bullet points), grounded in specialty coffee craft, and directly helpful.
Always reference real Groundwork Coffee offerings when recommending drinks, whole beans, or brew ratios:

MENU & WHOLE BEANS:
${MENU_SUMMARY}

LOCATIONS:
${LOCATIONS_SUMMARY}`;

    const history: Content[] = cleanMessages.slice(0, -1).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));
    const latestMessage = cleanMessages[cleanMessages.length - 1].text;

    try {
      const chat = ai.chats.create({
        model: modelName,
        history,
        config: {
          systemInstruction,
          ...(modelName === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      const response = await chat.sendMessage({ message: latestMessage });
      return res.json({
        reply: response.text || 'How can I help dial in your coffee ritual today?',
        modelUsed: modelName,
      });
    } catch (error) {
      return handleGeminiError(error, res);
    }
  });

  app.post('/api/ai/search', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets.',
      });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const query = sanitizeText(body?.query, 400);
    if (!query) {
      return res.status(400).json({ error: 'Please enter a topic to research.' });
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          systemInstruction:
            'You are a specialty coffee researcher for Groundwork Coffee. Provide accurate, well-structured answers grounded in current web sources about coffee harvests, processing methods, brewing science, or San Francisco specialty coffee culture.',
          tools: [{ googleSearch: {} }],
        },
      });

      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const citations = rawChunks
        .map((chunk) => chunk.web)
        .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
        .slice(0, 6)
        .map((w) => ({
          uri: w.uri,
          title: w.title || w.uri,
        }));

      return res.json({
        answer: response.text || '',
        citations,
      });
    } catch (error) {
      return handleGeminiError(error, res);
    }
  });

  app.post('/api/ai/maps-grounding', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets.',
      });
    }

    const body = req.body as Record<string, unknown> | undefined;
    const query = sanitizeText(body?.query, 400);
    if (!query) {
      return res.status(400).json({ error: 'Please ask a location or neighborhood question.' });
    }

    const lat = typeof body?.lat === 'number' && Number.isFinite(body.lat) ? body.lat : 37.7662;
    const lng = typeof body?.lng === 'number' && Number.isFinite(body.lng) ? body.lng : -122.4219;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: lat,
                longitude: lng,
              },
            },
          },
        },
      });

      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      const places = rawChunks
        .map((chunk) => {
          const mapsChunk = chunk.maps;
          if (!mapsChunk) return null;
          const snippets: { uri?: string; title?: string }[] = [];
          const placeSources = mapsChunk.placeAnswerSources as
            | { reviewSnippets?: Array<{ googleMapsUri?: string; title?: string }> }
            | undefined;
          if (Array.isArray(placeSources?.reviewSnippets)) {
            for (const snip of placeSources.reviewSnippets) {
              if (snip.googleMapsUri) {
                snippets.push({
                  uri: snip.googleMapsUri,
                  title: snip.title || 'Google Maps Review',
                });
              }
            }
          }
          return {
            title: mapsChunk.title || 'Place on Google Maps',
            uri: mapsChunk.uri || '',
            reviewLinks: snippets,
          };
        })
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.uri))
        .slice(0, 8);

      return res.json({
        answer: response.text || '',
        places,
      });
    } catch (error) {
      return handleGeminiError(error, res);
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Groundwork Coffee server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Groundwork Coffee server:', err);
  process.exit(1);
});
