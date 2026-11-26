import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, LogIn, MapPin, Phone, Search } from 'lucide-react';
import { CAFE_LOCATIONS, NavScreen } from '../data/coffeeData';
import type { ServerOrderResponse } from './CartDrawer';
import { CoffeeMapSection } from './CoffeeMapSection';
import { useAuth } from './AuthContext';
import { OrderStatusTimeline } from './OrderStatusTimeline';

interface TastingReservationResponse {
  confirmationCode: string;
  guestName: string;
  locationName: string;
  date: string;
  timeSlot: string;
  partySize: number;
  sessionType: string;
}

interface VisitViewProps {
  initialOrderLookup?: string;
  recentOrderNumbers: string[];
  onNavigate: (screen: NavScreen) => void;
}

export function VisitView({
  initialOrderLookup = '',
  recentOrderNumbers,
  onNavigate,
}: VisitViewProps) {
  const { user, authBusy, signInWithGoogle, getIdToken } = useAuth();
  const [orderInput, setOrderInput] = useState(initialOrderLookup);
  const [trackedOrder, setTrackedOrder] = useState<ServerOrderResponse | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [isSearchingOrder, setIsSearchingOrder] = useState(false);
  const [isRefreshingOrder, setIsRefreshingOrder] = useState(false);
  const [isAdvancingOrder, setIsAdvancingOrder] = useState(false);

  const [myOrders, setMyOrders] = useState<ServerOrderResponse[]>([]);
  const [myTastings, setMyTastings] = useState<TastingReservationResponse[]>([]);

  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [locationId, setLocationId] = useState(CAFE_LOCATIONS[0].id);
  const [date, setDate] = useState('2026-11-28');
  const [timeSlot, setTimeSlot] = useState('10:00 AM');
  const [partySize, setPartySize] = useState(2);
  const [sessionType, setSessionType] = useState('Single-Origin Pour-Over Flight');
  const [notes, setNotes] = useState('');
  const [tastingError, setTastingError] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [confirmedTasting, setConfirmedTasting] =
    useState<TastingReservationResponse | null>(null);

  useEffect(() => {
    if (user?.displayName && !guestName) setGuestName(user.displayName);
    if (user?.email && !guestEmail) setGuestEmail(user.email);
  }, [user, guestName, guestEmail]);

  const loadAccountActivity = useCallback(async () => {
    if (!user) {
      setMyOrders([]);
      setMyTastings([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;

    try {
      const [ordersRes, tastingsRes] = await Promise.all([
        fetch('/api/my/orders', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/my/tastings', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (ordersRes.ok) {
        const ordersData = (await ordersRes.json()) as { orders?: ServerOrderResponse[] };
        if (Array.isArray(ordersData.orders)) {
          setMyOrders(ordersData.orders);
          if (!initialOrderLookup && ordersData.orders.length > 0) {
            const latestOrder =
              ordersData.orders.find((o) => o.status !== 'Completed') ?? ordersData.orders[0];
            setTrackedOrder((prev) => prev ?? latestOrder);
            setOrderInput((prev) => prev || latestOrder.orderNumber);
          }
        }
      }
      if (tastingsRes.ok) {
        const tastingsData = (await tastingsRes.json()) as {
          upcoming?: TastingReservationResponse[];
        };
        if (Array.isArray(tastingsData.upcoming)) {
          setMyTastings(tastingsData.upcoming);
        }
      }
    } catch {
      // Ignore transient load errors
    }
  }, [user, getIdToken, initialOrderLookup]);

  useEffect(() => {
    void loadAccountActivity();
  }, [loadAccountActivity]);

  const lookupOrder = useCallback(
    async (codeToLookup: string) => {
      const cleaned = codeToLookup.trim().toUpperCase();
      if (!cleaned) {
        setLookupError('Enter an order number such as GW-4812A.');
        return;
      }
      const token = await getIdToken();
      if (!token) {
        setLookupError('Please sign in with Google to view your order status.');
        return;
      }
      setIsSearchingOrder(true);
      setLookupError('');
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(cleaned)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { order?: ServerOrderResponse; error?: string };
        if (!res.ok || !data.order) {
          setTrackedOrder(null);
          setLookupError(data.error || 'Order not found.');
          return;
        }
        setTrackedOrder(data.order);
      } catch {
        setLookupError('Unable to check order status right now.');
      } finally {
        setIsSearchingOrder(false);
      }
    },
    [getIdToken]
  );

  const refreshOrderStatus = useCallback(
    async (orderNumber: string) => {
      const token = await getIdToken();
      if (!token) return;
      setIsRefreshingOrder(true);
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { order?: ServerOrderResponse };
        if (res.ok && data.order) {
          setTrackedOrder(data.order);
        }
      } catch {
        // Keep current order state on transient polling errors
      } finally {
        setIsRefreshingOrder(false);
      }
    },
    [getIdToken]
  );

  useEffect(() => {
    if (initialOrderLookup && user) {
      setOrderInput(initialOrderLookup);
      void lookupOrder(initialOrderLookup);
    }
  }, [initialOrderLookup, user, lookupOrder]);

  const handleAdvanceStatus = async () => {
    if (!trackedOrder) return;
    const token = await getIdToken();
    if (!token) return;
    setIsAdvancingOrder(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(trackedOrder.orderNumber)}/advance`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = (await res.json()) as { order?: ServerOrderResponse };
      if (res.ok && data.order) {
        setTrackedOrder(data.order);
        void loadAccountActivity();
      }
    } catch {
      // Ignore transient error
    } finally {
      setIsAdvancingOrder(false);
    }
  };

  const handleReserveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTastingError('');
    const token = await getIdToken();
    if (!token) {
      setTastingError('Please sign in with Google above to confirm your tasting seat.');
      return;
    }

    setIsBooking(true);

    try {
      const res = await fetch('/api/tastings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          locationId,
          date,
          timeSlot,
          partySize,
          sessionType,
          notes: notes.trim(),
        }),
      });
      const data = (await res.json()) as {
        reservation?: TastingReservationResponse;
        error?: string;
      };
      if (!res.ok || !data.reservation) {
        setTastingError(data.error || 'Could not confirm tasting seat.');
        return;
      }
      setConfirmedTasting(data.reservation);
      void loadAccountActivity();
    } catch {
      setTastingError('Network error while booking your tasting seat.');
    } finally {
      setIsBooking(false);
    }
  };

  const combinedOrderCodes = Array.from(
    new Set([...myOrders.map((o) => o.orderNumber), ...recentOrderNumbers])
  ).slice(0, 6);

  return (
    <div className="space-y-14 md:space-y-20">
      <section className="max-w-2xl">
        <p className="text-xs font-medium text-[#6B3A1F] mb-2">
          San Francisco Flagship &amp; Waterfront Espresso Bar
        </p>
        <h1 className="font-serif text-4xl md:text-5xl font-semibold text-[#1C1C1C] leading-[1.14]">
          Visit the Roastery &amp; Track Orders
        </h1>
        <p className="mt-3 text-base text-[#52443D] leading-relaxed">
          Reserve seats at our Valencia Street pour-over tasting bar, check daily cafe hours, or
          follow your active bar pickup or courier order in real time.
        </p>
      </section>

      <section aria-labelledby="locations-heading" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {CAFE_LOCATIONS.map((loc) => (
          <article key={loc.id} className="card-sanctuary rounded-3xl p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#815600]">{loc.neighborhood}</p>
              <h2 id="locations-heading" className="font-serif text-2xl font-semibold text-[#1C1C1C]">
                {loc.name}
              </h2>
              <div className="space-y-2 pt-2 text-sm text-[#52443D]">
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#6B3A1F] shrink-0 mt-0.5" />
                  <span>{loc.address}</span>
                </p>
                <p className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#6B3A1F] shrink-0 mt-0.5" />
                  <span>
                    {loc.hoursWeekday} · {loc.hoursWeekend}
                  </span>
                </p>
                <p className="flex items-start gap-2.5 tabular-nums">
                  <Phone className="w-4 h-4 text-[#6B3A1F] shrink-0 mt-0.5" />
                  <span>{loc.phone}</span>
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F5E6D3] space-y-4">
              <ul className="space-y-1.5 text-xs text-[#52443D]">
                {loc.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate('brew')}
                className="px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] transition-colors cursor-pointer"
              >
                Order Pickup From Here
              </button>
            </div>
          </article>
        ))}
      </section>

      <CoffeeMapSection onSelectLocationPickup={() => onNavigate('brew')} />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 card-sanctuary rounded-3xl p-6 md:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#815600] mb-1">Valencia Tasting Counter</p>
              <h2 className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1C1C]">
                Reserve a Pour-Over Flight or Cupping
              </h2>
            </div>
            {!user && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] transition-colors cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[#F5E6D3]" />
                <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          {confirmedTasting ? (
            <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-6 space-y-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#6B3A1F]" />
                <div>
                  <p className="text-xs font-medium text-[#815600]">Reservation Confirmed</p>
                  <h3 className="font-serif text-xl font-semibold text-[#1C1C1C] tabular-nums">
                    Confirmation #{confirmedTasting.confirmationCode}
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2 border-t border-[#E8E2D3]">
                <div>
                  <span className="block text-xs text-[#736357]">Guest</span>
                  <span className="font-medium text-[#1C1C1C]">
                    {confirmedTasting.guestName} ({confirmedTasting.partySize} seats)
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-[#736357]">Session</span>
                  <span className="font-medium text-[#1C1C1C]">{confirmedTasting.sessionType}</span>
                </div>
                <div>
                  <span className="block text-xs text-[#736357]">Date &amp; Time</span>
                  <span className="font-medium text-[#1C1C1C] tabular-nums">
                    {confirmedTasting.date} · {confirmedTasting.timeSlot}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-[#736357]">Location</span>
                  <span className="font-medium text-[#1C1C1C]">{confirmedTasting.locationName}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmedTasting(null)}
                className="px-5 py-2.5 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-xs font-semibold text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
              >
                Book Another Table
              </button>
            </div>
          ) : (
            <form onSubmit={handleReserveSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="res-name" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Your Name
                  </label>
                  <input
                    id="res-name"
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  />
                </div>
                <div>
                  <label htmlFor="res-email" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="res-email"
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="maya@example.com"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="res-session" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Experience
                  </label>
                  <select
                    id="res-session"
                    value={sessionType}
                    onChange={(e) => setSessionType(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  >
                    <option value="Single-Origin Pour-Over Flight">
                      Single-Origin Pour-Over Flight
                    </option>
                    <option value="Morning Public Cupping">Morning Public Cupping</option>
                    <option value="Espresso & Milk Pairing">Espresso &amp; Milk Pairing</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="res-loc" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Cafe Location
                  </label>
                  <select
                    id="res-loc"
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  >
                    {CAFE_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="res-date" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Date
                  </label>
                  <input
                    id="res-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  />
                </div>
                <div>
                  <label htmlFor="res-time" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Time Slot
                  </label>
                  <select
                    id="res-time"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  >
                    <option value="9:00 AM">9:00 AM</option>
                    <option value="10:00 AM">10:00 AM</option>
                    <option value="11:30 AM">11:30 AM</option>
                    <option value="2:00 PM">2:00 PM</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="res-seats" className="block text-xs font-medium text-[#52443D] mb-1.5">
                    Guests
                  </label>
                  <select
                    id="res-seats"
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Guest' : 'Guests'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="res-notes" className="block text-xs font-medium text-[#52443D] mb-1.5">
                  Tasting Preferences (Optional)
                </label>
                <input
                  id="res-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Interested in washed Ethiopian florals or decaf options"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
                />
              </div>

              {tastingError && (
                <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
                  {tastingError}
                </p>
              )}

              <button
                type="submit"
                disabled={isBooking}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold hover:bg-[#4D2814] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-[#F5E6D3]" />
                <span>{isBooking ? 'Confirming Seat...' : 'Reserve Tasting Seats'}</span>
              </button>
            </form>
          )}

          {user && myTastings.length > 0 && (
            <div className="mt-6 pt-5 border-t border-[#F5E6D3] space-y-3">
              <h3 className="font-serif text-lg font-semibold text-[#1C1C1C]">
                Your Upcoming Tasting Reservations
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {myTastings.slice(0, 4).map((t) => (
                  <div
                    key={t.confirmationCode}
                    className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#1C1C1C]">
                      <span className="tabular-nums">#{t.confirmationCode}</span>
                      <span>{t.partySize} seats</span>
                    </div>
                    <p className="font-medium text-[#6B3A1F]">{t.sessionType}</p>
                    <p className="text-[#52443D] tabular-nums">
                      {t.date} · {t.timeSlot}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 card-sanctuary rounded-3xl p-6 md:p-8 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#815600] mb-1">Live Bar Queue</p>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1C1C]">
                Track Your Order
              </h2>
            </div>
            {!user && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#C8913A]/60 bg-[#FAF6EF] text-xs font-medium text-[#3E2723] hover:bg-[#F5E6D3]/60 transition-colors cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[#6B3A1F]" />
                <span>Sign In</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupOrder(orderInput);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#736357] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderInput}
                onChange={(e) => setOrderInput(e.target.value)}
                placeholder="Order # (e.g. GW-4812A)"
                aria-label="Order number lookup"
                className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearchingOrder}
              className="px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSearchingOrder ? 'Checking...' : 'Check'}
            </button>
          </form>

          {combinedOrderCodes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#736357]">Your Orders:</span>
              {combinedOrderCodes.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setOrderInput(code);
                    void lookupOrder(code);
                  }}
                  className="px-3 py-1 rounded-full border border-[#C8913A]/50 bg-[#FAF6EF] font-medium text-[#3E2723] hover:bg-[#F5E6D3]/60 tabular-nums cursor-pointer"
                >
                  #{code}
                </button>
              ))}
            </div>
          )}

          {lookupError && (
            <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
              {lookupError}
            </p>
          )}

          {trackedOrder ? (
            <OrderStatusTimeline
              order={trackedOrder}
              onRefreshOrder={refreshOrderStatus}
              onAdvanceStatus={handleAdvanceStatus}
              onOrderUpdated={(updatedOrder) => {
                setTrackedOrder(updatedOrder);
                void loadAccountActivity();
              }}
              isRefreshing={isRefreshingOrder}
              isAdvancing={isAdvancingOrder}
            />
          ) : (
            !lookupError && (
              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 text-xs text-[#52443D] leading-relaxed">
                Enter your order number above to follow live bar milestones from{' '}
                <span className="font-medium text-[#1C1C1C]">Roasting</span> and{' '}
                <span className="font-medium text-[#1C1C1C]">Pulling Shot</span> to{' '}
                <span className="font-medium text-[#1C1C1C]">Ready for Pickup</span>.
              </div>
            )
          )}
        </div>
      </section>
    </div>
  );
}
