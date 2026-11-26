import type { ServerOrderResponse } from '../components/CartDrawer';

export interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  retry?: {
    enabled: boolean;
  };
  handler: (response: RazorpayHandlerResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let razorpayLoadPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckout(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayLoadPromise) return razorpayLoadPromise;

  razorpayLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_URL}"]`
    );
    if (existing) {
      if (existing.dataset.loadFailed === 'true') {
        existing.remove();
      } else {
        existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), {
          once: true,
        });
        existing.addEventListener(
          'error',
          () => {
            razorpayLoadPromise = null;
            resolve(false);
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (!window.Razorpay) {
        razorpayLoadPromise = null;
      }
      resolve(Boolean(window.Razorpay));
    };
    script.onerror = () => {
      script.dataset.loadFailed = 'true';
      razorpayLoadPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayLoadPromise;
}

export async function startRazorpayCheckout({
  orderNumber,
  fallbackAmountCents,
  getIdToken,
  prefill,
  onVerified,
  onError,
  onDismiss,
}: {
  orderNumber: string;
  fallbackAmountCents: number;
  getIdToken: () => Promise<string | null>;
  prefill?: { name?: string; email?: string; contact?: string };
  onVerified: (order: ServerOrderResponse) => void;
  onError: (message: string) => void;
  onDismiss: () => void;
}): Promise<boolean> {
  const token = await getIdToken();
  if (!token) {
    onError('Please sign in with Google before completing Razorpay payment.');
    return false;
  }

  const scriptReady = await loadRazorpayCheckout();
  if (!scriptReady || !window.Razorpay) {
    onError('Unable to load Razorpay Checkout right now. Please check network access.');
    return false;
  }

  const createRes = await fetch('/api/payments/razorpay/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ orderNumber }),
  });

  const rzpData = (await createRes.json()) as {
    razorpayOrderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
    error?: string;
  };

  if (!createRes.ok || !rzpData.razorpayOrderId || !rzpData.keyId) {
    onError(rzpData.error || 'Unable to initialize Razorpay order.');
    return false;
  }

  const rzpModal = new window.Razorpay({
    key: rzpData.keyId,
    amount: rzpData.amount ?? fallbackAmountCents,
    currency: rzpData.currency || 'USD',
    name: 'Groundwork Coffee',
    description: `Roastery Order #${orderNumber}`,
    order_id: rzpData.razorpayOrderId,
    prefill,
    theme: {
      color: '#3E2723',
    },
    retry: {
      enabled: true,
    },
    handler: async (paymentResp) => {
      try {
        const latestToken = await getIdToken();
        const verifyRes = await fetch('/api/payments/razorpay/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${latestToken || token}`,
          },
          body: JSON.stringify({
            orderNumber,
            razorpayOrderId: paymentResp.razorpay_order_id,
            razorpayPaymentId: paymentResp.razorpay_payment_id,
            razorpaySignature: paymentResp.razorpay_signature,
          }),
        });
        const verifyData = (await verifyRes.json()) as {
          order?: ServerOrderResponse;
          error?: string;
        };
        if (!verifyRes.ok || !verifyData.order) {
          onError(verifyData.error || 'Razorpay payment verification failed.');
          return;
        }
        onVerified(verifyData.order);
      } catch {
        onError('Network error while verifying Razorpay payment.');
      }
    },
    modal: {
      ondismiss: () => {
        onDismiss();
      },
    },
  });

  rzpModal.open();
  return true;
}
