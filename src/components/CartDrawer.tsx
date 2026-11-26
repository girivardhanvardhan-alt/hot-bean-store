import { FormEvent, useEffect, useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  LogIn,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { CAFE_LOCATIONS, CoffeeProduct } from '../data/coffeeData';
import { ResilientImage } from './ResilientImage';
import { useAuth } from './AuthContext';
import { startRazorpayCheckout } from '../utils/razorpayClient';

export interface CartItem {
  key: string;
  product: CoffeeProduct;
  sizeId: string;
  sizeLabel: string;
  prepId: string;
  prepLabel: string;
  addOnIds: string[];
  addOnLabels: string[];
  unitPrice: number;
  quantity: number;
}

export type PaymentMethodChoice = 'stripe' | 'razorpay' | 'counter';

export interface ServerOrderResponse {
  orderNumber: string;
  createdAt: string;
  status:
    | 'Roasting'
    | 'Preparing'
    | 'Pulling Shot'
    | 'Ready for Pickup'
    | 'Out for Courier'
    | 'Completed';
  fulfillment: 'pickup' | 'delivery';
  locationName: string;
  pickupSlot?: string;
  customerFirstName: string;
  paymentMethod?: PaymentMethodChoice;
  paymentStatus?: 'pending' | 'paid' | 'failed' | 'pay_at_counter';
  paymentReference?: string;
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  items: {
    productId: string;
    productName: string;
    image: string;
    sizeLabel: string;
    prepLabel: string;
    addOnLabels: string[];
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
}

interface PaymentGatewayConfig {
  stripeEnabled: boolean;
  stripePublishableKey: string;
  razorpayEnabled: boolean;
  razorpayCurrency: string;
}

function StripePaymentForm({
  orderNumber,
  totalAmount,
  getIdToken,
  onPaid,
  onBack,
}: {
  orderNumber: string;
  totalAmount: number;
  getIdToken: () => Promise<string | null>;
  onPaid: (order: ServerOrderResponse) => void;
  onBack: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitting) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
      });

      if (result.error) {
        setErrorMsg(result.error.message || 'Card confirmation failed. Please check details.');
        return;
      }

      if (!result.paymentIntent || result.paymentIntent.status !== 'succeeded') {
        setErrorMsg(
          `Payment status: ${result.paymentIntent?.status || 'incomplete'}. Please try again.`
        );
        return;
      }

      const token = await getIdToken();
      if (!token) {
        setErrorMsg('Session expired. Please sign in again.');
        return;
      }

      const verifyRes = await fetch('/api/payments/stripe/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderNumber,
          paymentIntentId: result.paymentIntent.id,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        order?: ServerOrderResponse;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.order) {
        setErrorMsg(verifyData.error || 'Could not confirm Stripe payment with server.');
        return;
      }

      onPaid(verifyData.order);
    } catch {
      setErrorMsg('Network error while confirming Stripe payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handlePaySubmit} className="space-y-4">
      <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-4 space-y-1">
        <div className="flex items-center justify-between text-xs text-[#736357]">
          <span>Order #{orderNumber}</span>
          <span className="inline-flex items-center gap-1 text-[#6B3A1F] font-medium">
            <Lock className="w-3 h-3" />
            <span>Secured by Stripe</span>
          </span>
        </div>
        <p className="font-serif text-xl font-semibold text-[#1C1C1C] tabular-nums">
          Total Due: ${totalAmount.toFixed(2)}
        </p>
      </div>

      <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-4">
        <PaymentElement />
      </div>

      {errorMsg && (
        <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          disabled={submitting}
          onClick={onBack}
          className="px-5 py-3.5 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={!stripe || submitting}
          className="flex-1 py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#4D2814] disabled:opacity-60 transition-all cursor-pointer tabular-nums"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitting ? 'Confirming Payment...' : `Pay $${totalAmount.toFixed(2)}`}</span>
        </button>
      </div>
    </form>
  );
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearBag: () => void;
  onOrderConfirmed: (order: ServerOrderResponse) => void;
  onTrackOrder: (orderNumber: string) => void;
}

type DrawerStep = 'bag' | 'checkout' | 'pay-stripe' | 'confirmed';

function formatPaymentLabel(order: ServerOrderResponse): string {
  const method =
    order.paymentMethod === 'stripe'
      ? 'Stripe'
      : order.paymentMethod === 'razorpay'
      ? 'Razorpay'
      : 'Pay at Counter';
  if (order.paymentStatus === 'paid') return `${method} · Paid`;
  if (order.paymentStatus === 'pending') return `${method} · Pending`;
  if (order.paymentStatus === 'failed') return `${method} · Failed`;
  return method;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearBag,
  onOrderConfirmed,
  onTrackOrder,
}: CartDrawerProps) {
  const { user, authBusy, authError, signInWithGoogle, getIdToken } = useAuth();
  const [step, setStep] = useState<DrawerStep>('bag');
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('pickup');
  const [locationId, setLocationId] = useState<string>(CAFE_LOCATIONS[0].id);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [pickupSlot, setPickupSlot] = useState('In 15 minutes');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodChoice>('counter');
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>({
    stripeEnabled: false,
    stripePublishableKey: '',
    razorpayEnabled: false,
    razorpayCurrency: 'USD',
  });
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<ServerOrderResponse | null>(null);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<ServerOrderResponse | null>(null);

  const stripePromise = useMemo(() => {
    if (!gatewayConfig.stripeEnabled || !gatewayConfig.stripePublishableKey) return null;
    return loadStripe(gatewayConfig.stripePublishableKey);
  }, [gatewayConfig.stripeEnabled, gatewayConfig.stripePublishableKey]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentGatewayConfig | null) => {
        if (!active || !data) return;
        setGatewayConfig(data);
        setPaymentMethod((prev) => {
          if (prev !== 'counter') return prev;
          if (data.stripeEnabled) return 'stripe';
          if (data.razorpayEnabled) return 'razorpay';
          return 'counter';
        });
      })
      .catch(() => {
        // Keep defaults
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
  }, [user, customerName]);

  useEffect(() => {
    if (!isOpen) {
      if (step === 'confirmed') {
        setStep('bag');
        setReceipt(null);
      }
      setStripeClientSecret(null);
      setPendingOrder(null);
      setFormError('');
    }
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const deliveryFee = fulfillment === 'delivery' && subtotal < 45 && subtotal > 0 ? 4.5 : 0;
  const estimatedTax = Number((subtotal * 0.08625).toFixed(2));
  const total = subtotal + deliveryFee + estimatedTax;
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  const finalizeConfirmedOrder = (confirmedOrder: ServerOrderResponse) => {
    setReceipt(confirmedOrder);
    setStripeClientSecret(null);
    setPendingOrder(null);
    setStep('confirmed');
    onClearBag();
    onOrderConfirmed(confirmedOrder);
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim()) {
      setFormError('Please enter your name and mobile phone number for order updates.');
      return;
    }
    if (fulfillment === 'delivery' && (!address.trim() || !postalCode.trim())) {
      setFormError('Please provide a street address and postal code for local courier delivery.');
      return;
    }
    if (paymentMethod === 'stripe' && !gatewayConfig.stripeEnabled) {
      setFormError(
        'Stripe requires STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY in Settings > Secrets, or choose Pay at Counter.'
      );
      return;
    }
    if (paymentMethod === 'razorpay' && !gatewayConfig.razorpayEnabled) {
      setFormError(
        'Razorpay requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets, or choose Pay at Counter.'
      );
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      const token = await getIdToken();
      if (!token) {
        setFormError('Please sign in with Google above before placing your order.');
        return;
      }

      let orderRecord = pendingOrder;
      if (!orderRecord) {
        const response = await fetch('/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fulfillment,
            locationId,
            paymentMethod,
            customerName: customerName.trim(),
            phone: phone.trim(),
            address: address.trim(),
            postalCode: postalCode.trim(),
            pickupSlot,
            items: items.map((item) => ({
              productId: item.product.id,
              sizeId: item.sizeId,
              prepId: item.prepId,
              addOnIds: item.addOnIds,
              quantity: item.quantity,
            })),
          }),
        });

        const data = (await response.json()) as {
          order?: ServerOrderResponse;
          error?: string;
        };
        if (!response.ok || !data.order) {
          setFormError(data.error || 'Unable to submit your order right now.');
          return;
        }
        orderRecord = data.order;
      }

      if (paymentMethod === 'counter') {
        finalizeConfirmedOrder(orderRecord);
        return;
      }

      if (paymentMethod === 'stripe') {
        const intentRes = await fetch('/api/payments/stripe/create-intent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderNumber: orderRecord.orderNumber }),
        });
        const intentData = (await intentRes.json()) as {
          clientSecret?: string;
          error?: string;
        };
        if (!intentRes.ok || !intentData.clientSecret) {
          setPendingOrder(orderRecord);
          setFormError(intentData.error || 'Unable to start Stripe checkout.');
          return;
        }
        setPendingOrder(orderRecord);
        setStripeClientSecret(intentData.clientSecret);
        setStep('pay-stripe');
        return;
      }

      if (paymentMethod === 'razorpay') {
        setPendingOrder(orderRecord);
        const activeOrderNumber = orderRecord.orderNumber;
        await startRazorpayCheckout({
          orderNumber: activeOrderNumber,
          fallbackAmountCents: Math.round(orderRecord.total * 100),
          getIdToken,
          prefill: {
            name: customerName.trim(),
            email: user?.email || undefined,
            contact: phone.trim(),
          },
          onVerified: (verifiedOrder) => {
            setIsSubmitting(false);
            finalizeConfirmedOrder(verifiedOrder);
          },
          onError: (msg) => {
            setIsSubmitting(false);
            setFormError(msg);
          },
          onDismiss: () => {
            setIsSubmitting(false);
            setFormError(
              `Payment paused for Order #${activeOrderNumber}. Complete payment or track your order to pay later.`
            );
          },
        });
        return;
      }
    } catch {
      setFormError('Network error while connecting to the roastery. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#271310]/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Order Bag"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-[#FFFDF9] border-l border-[#F5E6D3] shadow-[-12px_0_40px_rgba(39,19,16,0.16)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#F5E6D3]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1C1C1C]">
              {step === 'bag' && 'Your Order Bag'}
              {step === 'checkout' && 'Pickup & Payment'}
              {step === 'pay-stripe' && 'Card & Wallet Payment'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
            {step === 'bag' && (
              <p className="text-xs text-[#736357] tabular-nums mt-0.5">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} · Roasted fresh daily
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order bag"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3]/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'confirmed' && receipt ? (
            <div className="py-6 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-[#6B3A1F]" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-xs font-medium text-[#815600]">Verified Roastery Receipt</p>
                <h3 className="font-serif text-2xl font-semibold text-[#1C1C1C] mt-1 tabular-nums">
                  Order #{receipt.orderNumber} Confirmed
                </h3>
                <p className="text-sm text-[#52443D] mt-2">
                  Thank you, {receipt.customerFirstName}. Stage: {receipt.status}.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 text-left space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#736357]">Location</span>
                  <span className="font-medium text-[#1C1C1C] text-right">
                    {receipt.locationName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#736357]">Fulfillment</span>
                  <span className="font-medium text-[#1C1C1C] capitalize">
                    {receipt.fulfillment}
                    {receipt.pickupSlot ? ` · ${receipt.pickupSlot}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#736357]">Payment</span>
                  <span className="font-medium text-[#1C1C1C]">
                    {formatPaymentLabel(receipt)}
                  </span>
                </div>
                {receipt.paymentReference && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#736357]">Reference</span>
                    <span className="font-mono text-[#52443D] truncate max-w-[200px]">
                      {receipt.paymentReference}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-3 border-t border-[#E8E2D3]">
                  <span className="text-[#736357]">
                    {receipt.paymentStatus === 'paid' ? 'Total Paid' : 'Order Total (incl. tax)'}
                  </span>
                  <span className="font-semibold text-[#1C1C1C] tabular-nums">
                    ${receipt.total.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const code = receipt.orderNumber;
                    setStep('bag');
                    onClose();
                    onTrackOrder(code);
                  }}
                  className="w-full py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#4D2814] transition-colors cursor-pointer"
                >
                  <span>Track Live Order Status</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('bag');
                    onClose();
                  }}
                  className="w-full py-3 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                >
                  Continue Browsing
                </button>
              </div>
            </div>
          ) : step === 'pay-stripe' && stripeClientSecret && stripePromise && pendingOrder ? (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret: stripeClientSecret,
                appearance: {
                  theme: 'stripe',
                  variables: {
                    colorPrimary: '#3E2723',
                    colorBackground: '#FFFDF9',
                    colorText: '#1C1C1C',
                    borderRadius: '14px',
                  },
                },
              }}
            >
              <StripePaymentForm
                orderNumber={pendingOrder.orderNumber}
                totalAmount={pendingOrder.total}
                getIdToken={getIdToken}
                onPaid={finalizeConfirmedOrder}
                onBack={() => {
                  setStripeClientSecret(null);
                  setStep('checkout');
                }}
              />
            </Elements>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-14 h-14 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] flex items-center justify-center text-[#6B3A1F] mb-4">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.5} />
              </div>
              <h3 className="font-serif text-xl font-medium text-[#1C1C1C]">Your bag is resting</h3>
              <p className="text-sm text-[#52443D] mt-2 max-w-[260px]">
                Select a pour-over carafe, morning pastry, or single-origin roast to begin your
                order.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 px-6 py-2.5 rounded-full border border-[#C8913A] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
              >
                Browse Offerings
              </button>
            </div>
          ) : step === 'bag' ? (
            <div className="divide-y divide-[#F5E6D3]">
              {items.map((item) => (
                <div key={item.key} className="py-4 first:pt-0 flex gap-3.5">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F5F0E6] shrink-0">
                    <ResilientImage
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-base font-medium text-[#1C1C1C] leading-snug">
                        {item.product.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.key)}
                        aria-label={`Remove ${item.product.name}`}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#736357] hover:text-[#BA1A1A] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                    <p className="text-xs text-[#736357] mt-0.5">
                      {item.sizeLabel} · {item.prepLabel}
                      {item.addOnLabels.length > 0 ? ` · ${item.addOnLabels.join(', ')}` : ''}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C5] bg-[#FAF6EF] px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, -1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3] transition-colors cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3] transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#1C1C1C] tabular-nums">
                        ${(item.unitPrice * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              {!user && (
                <div className="rounded-2xl bg-[#FAF6EF] border border-[#C8913A]/45 p-4 space-y-3">
                  <p className="text-xs text-[#52443D] leading-relaxed">
                    Sign in with Google to save your receipt and track live bar status.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle()}
                    className="w-full py-2.5 px-4 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#4D2814] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#F5E6D3]" />
                    <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                  </button>
                  {authError && <p className="text-xs text-[#BA1A1A]">{authError}</p>}
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-[#736357] mb-2">
                  Fulfillment Method
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5]">
                  <button
                    type="button"
                    onClick={() => setFulfillment('pickup')}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      fulfillment === 'pickup'
                        ? 'bg-[#3E2723] text-[#FFFDF9]'
                        : 'text-[#52443D] hover:text-[#1C1C1C]'
                    }`}
                  >
                    Cafe Pickup
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillment('delivery')}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      fulfillment === 'delivery'
                        ? 'bg-[#3E2723] text-[#FFFDF9]'
                        : 'text-[#52443D] hover:text-[#1C1C1C]'
                    }`}
                  >
                    Local Courier
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pickup-loc" className="block text-xs font-medium text-[#52443D] mb-1.5">
                  {fulfillment === 'pickup' ? 'Pickup Cafe Bar' : 'Dispatching Roastery'}
                </label>
                <select
                  id="pickup-loc"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                >
                  {CAFE_LOCATIONS.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cust-name" className="block text-xs font-medium text-[#52443D] mb-1.5">
                  Full Name
                </label>
                <input
                  id="cust-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Elena Rostova"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                />
              </div>

              <div>
                <label htmlFor="cust-phone" className="block text-xs font-medium text-[#52443D] mb-1.5">
                  Mobile Phone
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(415) 555-0194"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                />
              </div>

              {fulfillment === 'pickup' ? (
                <div>
                  <label htmlFor="pickup-slot" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Pickup Time
                  </label>
                  <select
                    id="pickup-slot"
                    value={pickupSlot}
                    onChange={(e) => setPickupSlot(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                  >
                    <option value="In 15 minutes">In 15 minutes (Standard Bar)</option>
                    <option value="In 30 minutes">In 30 minutes</option>
                    <option value="Tomorrow 8:30 AM">Tomorrow 8:30 AM</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="cust-address" className="block text-xs font-medium text-[#52443D] mb-1.5">
                      Delivery Street Address
                    </label>
                    <input
                      id="cust-address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="412 Valencia Street, Apt 3B"
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cust-postal" className="block text-xs font-medium text-[#52443D] mb-1.5">
                      Postal Code
                    </label>
                    <input
                      id="cust-postal"
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="94103"
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] focus:border-[#C8913A]"
                    />
                  </div>
                </div>
              )}

              <div className="pt-1 space-y-2">
                <span className="block text-xs font-medium text-[#736357]">Payment Method</span>
                <div className="space-y-2" role="radiogroup" aria-label="Payment method">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === 'stripe'}
                    onClick={() => {
                      setPaymentMethod('stripe');
                      setFormError('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'stripe'
                        ? 'border-[#C8913A] bg-[#FAF6EF]'
                        : 'border-[#DFD5C5] bg-[#FFFDF9] hover:border-[#C8913A]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CreditCard className="w-4 h-4 text-[#3E2723] shrink-0" />
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-[#1C1C1C]">
                          Stripe
                        </span>
                        <span className="block text-xs text-[#736357] truncate">
                          {gatewayConfig.stripeEnabled
                            ? 'Credit, debit card & express wallet'
                            : 'Requires STRIPE_SECRET_KEY & STRIPE_PUBLISHABLE_KEY'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'stripe' ? 'border-[#C8913A]' : 'border-[#827472]/50'
                      }`}
                    >
                      {paymentMethod === 'stripe' && (
                        <span className="w-2 h-2 rounded-full bg-[#3E2723]" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === 'razorpay'}
                    onClick={() => {
                      setPaymentMethod('razorpay');
                      setFormError('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'razorpay'
                        ? 'border-[#C8913A] bg-[#FAF6EF]'
                        : 'border-[#DFD5C5] bg-[#FFFDF9] hover:border-[#C8913A]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Wallet className="w-4 h-4 text-[#3E2723] shrink-0" />
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-[#1C1C1C]">
                          Razorpay
                        </span>
                        <span className="block text-xs text-[#736357] truncate">
                          {gatewayConfig.razorpayEnabled
                            ? `UPI, cards & netbanking (${gatewayConfig.razorpayCurrency}) · Verified`
                            : 'Requires RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'razorpay' ? 'border-[#C8913A]' : 'border-[#827472]/50'
                      }`}
                    >
                      {paymentMethod === 'razorpay' && (
                        <span className="w-2 h-2 rounded-full bg-[#3E2723]" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === 'counter'}
                    onClick={() => {
                      setPaymentMethod('counter');
                      setFormError('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'counter'
                        ? 'border-[#C8913A] bg-[#FAF6EF]'
                        : 'border-[#DFD5C5] bg-[#FFFDF9] hover:border-[#C8913A]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Store className="w-4 h-4 text-[#3E2723] shrink-0" />
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-[#1C1C1C]">
                          {fulfillment === 'pickup' ? 'Pay at Cafe Counter' : 'Pay on Delivery'}
                        </span>
                        <span className="block text-xs text-[#736357] truncate">
                          Tap or pay when collecting your order
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'counter' ? 'border-[#C8913A]' : 'border-[#827472]/50'
                      }`}
                    >
                      {paymentMethod === 'counter' && (
                        <span className="w-2 h-2 rounded-full bg-[#3E2723]" />
                      )}
                    </span>
                  </button>
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
                  {formError}
                </p>
              )}
            </form>
          )}
        </div>

        {items.length > 0 && step !== 'confirmed' && step !== 'pay-stripe' && (
          <div className="p-6 border-t border-[#F5E6D3] bg-[#FAF6EF]/80 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-[#52443D]">
                <span>Subtotal</span>
                <span className="tabular-nums">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[#52443D]">
                <span>Estimated Tax</span>
                <span className="tabular-nums">${estimatedTax.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[#52443D]">
                <span>
                  {fulfillment === 'delivery'
                    ? subtotal >= 45
                      ? 'Courier (Free $45+)'
                      : 'Local Courier'
                    : 'Cafe Pickup'}
                </span>
                <span className="tabular-nums">
                  {deliveryFee === 0 ? 'Free' : `$${deliveryFee.toFixed(2)}`}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#DFD5C5] text-base font-semibold text-[#1C1C1C]">
                <span>Total</span>
                <span className="tabular-nums">${total.toFixed(2)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold hover:bg-[#4D2814] hover:shadow-[0_6px_18px_rgba(62,39,35,0.2)] transition-all cursor-pointer"
              >
                Continue to Checkout
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep('bag')}
                  className="px-5 py-3.5 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={isSubmitting}
                  className="flex-1 py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold hover:bg-[#4D2814] disabled:opacity-60 transition-all cursor-pointer tabular-nums"
                >
                  {isSubmitting
                    ? 'Preparing Checkout...'
                    : paymentMethod === 'stripe'
                    ? `Continue to Stripe · $${total.toFixed(2)}`
                    : paymentMethod === 'razorpay'
                    ? `Pay with Razorpay · $${total.toFixed(2)}`
                    : `Place Order · $${total.toFixed(2)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
