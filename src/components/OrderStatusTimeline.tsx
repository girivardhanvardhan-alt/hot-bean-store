import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coffee,
  Flame,
  RefreshCw,
  ShoppingBag,
  Truck,
  Wallet,
} from 'lucide-react';
import type { ServerOrderResponse } from './CartDrawer';
import { useAuth } from './AuthContext';
import { startRazorpayCheckout } from '../utils/razorpayClient';

interface OrderStatusTimelineProps {
  order: ServerOrderResponse;
  onRefreshOrder: (orderNumber: string) => Promise<void>;
  onAdvanceStatus: () => Promise<void>;
  onOrderUpdated?: (order: ServerOrderResponse) => void;
  isRefreshing?: boolean;
  isAdvancing?: boolean;
}

interface TimelineStage {
  key: 'roasting' | 'pulling' | 'ready' | 'completed';
  label: string;
  detail: string;
  icon: typeof Flame;
}

function getStagesForFulfillment(fulfillment: 'pickup' | 'delivery'): TimelineStage[] {
  return [
    {
      key: 'roasting',
      label: 'Roasting',
      detail: 'Batch prep, bean weighing & precision grind',
      icon: Flame,
    },
    {
      key: 'pulling',
      label: 'Pulling Shot',
      detail: 'Espresso extraction, milk steaming & pour-over bloom',
      icon: Coffee,
    },
    {
      key: 'ready',
      label: fulfillment === 'pickup' ? 'Ready for Pickup' : 'Out for Courier',
      detail:
        fulfillment === 'pickup'
          ? 'Waiting at the Valencia & Ferry pickup counter'
          : 'Handed off to local San Francisco courier',
      icon: fulfillment === 'pickup' ? ShoppingBag : Truck,
    },
    {
      key: 'completed',
      label: 'Completed',
      detail: 'Order fulfilled — enjoy your cup',
      icon: CheckCircle2,
    },
  ];
}

function getStageIndex(status: ServerOrderResponse['status']): number {
  switch (status) {
    case 'Roasting':
    case 'Preparing':
      return 0;
    case 'Pulling Shot':
      return 1;
    case 'Ready for Pickup':
    case 'Out for Courier':
      return 2;
    case 'Completed':
      return 3;
    default:
      return 0;
  }
}

export function OrderStatusTimeline({
  order,
  onRefreshOrder,
  onAdvanceStatus,
  onOrderUpdated,
  isRefreshing = false,
  isAdvancing = false,
}: OrderStatusTimelineProps) {
  const { user, getIdToken } = useAuth();
  const [isPayingRazorpay, setIsPayingRazorpay] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  const stages = getStagesForFulfillment(order.fulfillment);
  const activeStageIndex = getStageIndex(order.status);
  const displayStatus = order.status === 'Preparing' ? 'Roasting' : order.status;
  const needsRazorpayPayment =
    order.paymentMethod === 'razorpay' &&
    (order.paymentStatus === 'pending' || order.paymentStatus === 'failed');

  const triggerRefresh = useCallback(async () => {
    await onRefreshOrder(order.orderNumber);
    setLastUpdatedLabel(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  }, [onRefreshOrder, order.orderNumber]);

  const handleCompleteRazorpay = async () => {
    if (isPayingRazorpay) return;
    setIsPayingRazorpay(true);
    setPaymentFeedback('');
    try {
      await startRazorpayCheckout({
        orderNumber: order.orderNumber,
        fallbackAmountCents: Math.round(order.total * 100),
        getIdToken,
        prefill: {
          name: order.customerFirstName,
          email: user?.email || undefined,
        },
        onVerified: (updatedOrder) => {
          setIsPayingRazorpay(false);
          setPaymentFeedback('');
          if (onOrderUpdated) {
            onOrderUpdated(updatedOrder);
          } else {
            void triggerRefresh();
          }
        },
        onError: (msg) => {
          setIsPayingRazorpay(false);
          setPaymentFeedback(msg);
        },
        onDismiss: () => {
          setIsPayingRazorpay(false);
        },
      });
    } catch {
      setIsPayingRazorpay(false);
      setPaymentFeedback('Unable to start Razorpay checkout right now.');
    }
  };

  useEffect(() => {
    setLastUpdatedLabel(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
    setPaymentFeedback('');
  }, [order.orderNumber, order.status, order.paymentStatus]);

  useEffect(() => {
    if (order.status === 'Completed') return;
    const interval = window.setInterval(() => {
      void triggerRefresh();
    }, 12000);
    return () => window.clearInterval(interval);
  }, [order.status, triggerRefresh]);

  return (
    <div
      className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 space-y-5"
      aria-label={`Live status timeline for order ${order.orderNumber}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#736357] tabular-nums">
            <span>Order #{order.orderNumber}</span>
            <span aria-hidden="true">·</span>
            <span>Updated {lastUpdatedLabel}</span>
          </div>
          <h3 className="font-serif text-2xl font-semibold text-[#1C1C1C] mt-0.5">
            {displayStatus}
          </h3>
        </div>

        <span className="text-sm font-semibold text-[#1C1C1C] tabular-nums shrink-0">
          ${order.total.toFixed(2)}
        </span>
      </div>

      <div className="text-xs text-[#52443D] flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{order.locationName}</span>
        <span aria-hidden="true">·</span>
        <span className="capitalize">
          {order.fulfillment}
          {order.pickupSlot ? ` (${order.pickupSlot})` : ''}
        </span>
        {order.paymentMethod && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {order.paymentMethod === 'stripe'
                ? 'Stripe'
                : order.paymentMethod === 'razorpay'
                ? 'Razorpay'
                : 'Pay at Counter'}
              {order.paymentStatus === 'paid'
                ? ' (Paid)'
                : order.paymentStatus === 'pending'
                ? ' (Pending)'
                : order.paymentStatus === 'failed'
                ? ' (Payment Failed)'
                : ''}
            </span>
          </>
        )}
        {order.paymentReference && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-[#736357]">{order.paymentReference}</span>
          </>
        )}
      </div>

      {paymentFeedback && (
        <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
          {paymentFeedback}
        </p>
      )}

      <ol className="space-y-0 pt-1" aria-label="Order preparation progress">
        {stages.map((stage, index) => {
          const isComplete = index < activeStageIndex || order.status === 'Completed';
          const isCurrent = index === activeStageIndex && order.status !== 'Completed';
          const isLast = index === stages.length - 1;
          const Icon = stage.icon;

          return (
            <li key={stage.key} className="relative flex gap-3.5 pb-5 last:pb-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[15px] top-8 bottom-0 w-px transition-colors ${
                    isComplete ? 'bg-[#C8913A]' : 'bg-[#DFD5C5]'
                  }`}
                />
              )}

              <div
                className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                  isComplete
                    ? 'bg-[#3E2723] border-[#3E2723] text-[#FFFDF9]'
                    : isCurrent
                    ? 'bg-[#FFFDF9] border-2 border-[#C8913A] text-[#3E2723]'
                    : 'bg-[#FAF6EF] border-[#DFD5C5] text-[#736357]'
                }`}
              >
                {isComplete ? (
                  <Check className="w-4 h-4 text-[#F5E6D3]" strokeWidth={2.25} />
                ) : (
                  <Icon className="w-4 h-4" strokeWidth={1.85} />
                )}
              </div>

              <div className="pt-0.5 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-medium ${
                      isComplete || isCurrent ? 'text-[#1C1C1C]' : 'text-[#736357]'
                    }`}
                  >
                    {stage.label}
                  </span>
                  <span className="text-[11px] font-medium tabular-nums shrink-0 text-[#6B3A1F]">
                    {isComplete ? 'Done' : isCurrent ? 'Active' : `Step ${index + 1}`}
                  </span>
                </div>
                <p
                  className={`text-xs mt-0.5 leading-relaxed ${
                    isComplete || isCurrent ? 'text-[#52443D]' : 'text-[#736357]/80'
                  }`}
                >
                  {stage.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <ul className="divide-y divide-[#E8E2D3] text-xs pt-2 border-t border-[#E8E2D3]">
        {order.items.map((item, idx) => (
          <li key={`${item.productId}-${idx}`} className="py-2 flex justify-between gap-2">
            <span className="text-[#1C1C1C]">
              {item.quantity}x {item.productName} ({item.sizeLabel})
            </span>
            <span className="tabular-nums text-[#52443D] shrink-0">
              ${item.lineTotal.toFixed(2)}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {needsRazorpayPayment && (
          <button
            type="button"
            disabled={isPayingRazorpay}
            onClick={() => void handleCompleteRazorpay()}
            className="w-full py-2.5 px-4 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#4D2814] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5 text-[#F5E6D3]" />
            <span>
              {isPayingRazorpay
                ? 'Opening Razorpay...'
                : `Pay $${order.total.toFixed(2)} via Razorpay`}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void triggerRefresh()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-[#DFD5C5] bg-[#FFFDF9] text-xs font-medium text-[#3E2723] hover:border-[#C8913A] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Refreshing...' : 'Refresh Status'}</span>
        </button>

        {order.status !== 'Completed' && (
          <button
            type="button"
            disabled={isAdvancing}
            onClick={() => void onAdvanceStatus()}
            className="flex-1 py-2.5 px-4 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-xs font-semibold text-[#3E2723] hover:bg-[#F5E6D3]/50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAdvancing ? 'Updating Stage...' : 'Advance Next Bar Stage'}
          </button>
        )}
      </div>
    </div>
  );
}
