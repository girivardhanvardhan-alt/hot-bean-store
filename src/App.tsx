import { FormEvent, MouseEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Search } from 'lucide-react';
import {
  COFFEE_CATALOG,
  HERO_IMAGE,
  NavScreen,
  ORIGIN_STORIES,
} from './data/coffeeData';
import { Header, SCREEN_PATHS } from './components/Header';
import { CatalogProduct, ProductCard } from './components/ProductCard';
import { CartCustomizationPayload, ProductModal } from './components/ProductModal';
import { CartDrawer, CartItem, ServerOrderResponse } from './components/CartDrawer';
import { OriginsView } from './components/OriginsView';
import { VisitView } from './components/VisitView';
import { ResilientImage } from './components/ResilientImage';
import { AiConciergeDrawer } from './components/AiConciergeDrawer';
import { AuthProvider, useAuth } from './components/AuthContext';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';

const BAG_STORAGE_KEY = 'groundwork_coffee_bag_v1';
const ORDERS_STORAGE_KEY = 'groundwork_recent_orders_v1';

type HomeFilter = 'all' | 'brew' | 'bean';
type RoastFilter = 'all' | 'light' | 'medium' | 'dark';

function screenFromPath(pathname: string): NavScreen {
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/menu') return 'brew';
  if (clean === '/roasts') return 'beans';
  if (clean === '/origins') return 'origins';
  if (clean === '/visit') return 'visit';
  return 'home';
}

function AppContent() {
  const { user, getIdToken, signInWithGoogle, favoriteIds, toggleFavorite } = useAuth();
  const [activeScreen, setActiveScreen] = useState<NavScreen>(() =>
    screenFromPath(window.location.pathname)
  );
  const [catalog, setCatalog] = useState<CatalogProduct[]>(COFFEE_CATALOG);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('all');
  const [roastFilter, setRoastFilter] = useState<RoastFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isConciergeOpen, setIsConciergeOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lookupOrderNumber, setLookupOrderNumber] = useState('');

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(BAG_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [recentOrders, setRecentOrders] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const refreshMenu = useCallback(async () => {
    try {
      const res = await fetch('/api/menu');
      if (!res.ok) return;
      const data = (await res.json()) as { products?: CatalogProduct[] };
      if (Array.isArray(data.products) && data.products.length > 0) {
        setCatalog(data.products);
      }
    } catch {
      // Keep initial catalog fallback if offline
    }
  }, []);

  useEffect(() => {
    void refreshMenu();
  }, [refreshMenu]);

  useEffect(() => {
    const handlePopState = () => {
      setActiveScreen(screenFromPath(window.location.pathname));
    };
    const handleQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(recentOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentOrders]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleNavigate = (screen: NavScreen) => {
    setActiveScreen(screen);
    setSearchQuery('');
    setRoastFilter('all');
    const targetPath = SCREEN_PATHS[screen];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFooterLink = (e: MouseEvent<HTMLAnchorElement>, screen: NavScreen) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    handleNavigate(screen);
  };

  const addCustomizedItem = (payload: CartCustomizationPayload) => {
    const key = [
      payload.product.id,
      payload.sizeId,
      payload.prepId,
      payload.addOnIds.slice().sort().join(','),
    ].join('::');

    setCartItems((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + payload.quantity } : item
        );
      }
      return [
        ...prev,
        {
          key,
          product: payload.product,
          sizeId: payload.sizeId,
          sizeLabel: payload.sizeLabel,
          prepId: payload.prepId,
          prepLabel: payload.prepLabel,
          addOnIds: payload.addOnIds,
          addOnLabels: payload.addOnLabels,
          unitPrice: payload.unitPrice,
          quantity: payload.quantity,
        },
      ];
    });

    setToastMessage(`Added ${payload.product.name} to bag`);
  };

  const handleQuickAdd = (product: CatalogProduct) => {
    const defaultSize = product.sizeOptions[0];
    const defaultPrep = product.prepOptions[0];
    addCustomizedItem({
      product,
      sizeId: defaultSize.id,
      sizeLabel: defaultSize.label,
      prepId: defaultPrep.id,
      prepLabel: defaultPrep.label,
      addOnIds: [],
      addOnLabels: [],
      unitPrice: product.basePrice + defaultSize.priceDelta,
      quantity: 1,
    });
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCartItems((prev) => prev.filter((item) => item.key !== key));
  };

  const handleOrderConfirmed = (order: ServerOrderResponse) => {
    setRecentOrders((prev) => [order.orderNumber, ...prev.filter((c) => c !== order.orderNumber)].slice(0, 5));
    void refreshMenu();
  };

  const handleTrackOrder = (orderNumber: string) => {
    setLookupOrderNumber(orderNumber);
    handleNavigate('visit');
  };

  const handleToggleFavorite = async (product: CatalogProduct) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const currentlyFav = favoriteIds.includes(product.id);
    await toggleFavorite({ id: product.id, name: product.name, kind: product.kind });
    setToastMessage(
      currentlyFav ? `Removed ${product.name} from favorites` : `Saved ${product.name} to favorites`
    );
  };

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNewsletterStatus(null);
    const token = await getIdToken();
    if (!token) {
      setNewsletterStatus({
        type: 'error',
        text: 'Please sign in with Google above to join the Roaster Dispatch.',
      });
      return;
    }
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setNewsletterStatus({ type: 'error', text: data.error || 'Could not subscribe.' });
        return;
      }
      setNewsletterStatus({
        type: 'success',
        text: data.message || 'Subscribed to Roaster Dispatch.',
      });
      setNewsletterEmail('');
    } catch {
      setNewsletterStatus({ type: 'error', text: 'Network error. Please try again.' });
    }
  };

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (activeScreen === 'brew' && item.kind !== 'brew') return false;
      if (activeScreen === 'beans' && item.kind !== 'bean') return false;
      if (activeScreen === 'home' && homeFilter !== 'all' && item.kind !== homeFilter) {
        return false;
      }

      if (roastFilter === 'light' && item.roastLevel > 2) return false;
      if (roastFilter === 'medium' && item.roastLevel !== 3) return false;
      if (roastFilter === 'dark' && item.roastLevel < 4) return false;

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.origin.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tastingNotes.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [activeScreen, catalog, homeFilter, roastFilter, searchQuery]);

  const primaryStory = ORIGIN_STORIES[0];
  const primaryStoryProduct = catalog.find((p) => p.id === primaryStory.linkedProductId);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6EF] text-[#1C1C1C]">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        bagCount={totalBagCount}
        onOpenBag={() => setIsBagOpen(true)}
        onOpenConcierge={() => setIsConciergeOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-5 md:px-8 lg:px-10 pt-8 md:pt-12 pb-28 md:pb-20">
        {activeScreen === 'home' && (
          <div className="space-y-16 md:space-y-24">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center py-2">
                <p className="text-xs font-medium text-[#6B3A1F] tracking-wide mb-3">
                  Valencia Street Roastery &amp; Bar · Open Today 7:00 AM – 4:30 PM
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[52px] font-semibold text-[#1C1C1C] leading-[1.12] tracking-[-0.02em]">
                  Crafted for the Quiet Morning Ritual
                </h1>
                <p className="mt-5 text-base md:text-[17px] text-[#52443D] leading-relaxed max-w-xl">
                  Order stoneware pour-overs, morning laminated pastries, and small-batch whole
                  beans roasted on our Valencia Street drum roaster for pickup or local delivery.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleNavigate('brew')}
                    className="px-7 py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold hover:bg-[#4D2814] hover:shadow-[0_6px_18px_rgba(62,39,35,0.22)] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    Order Cafe Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('beans')}
                    className="px-6 py-3.5 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/45 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Shop Whole Beans
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('visit')}
                    className="px-4 py-3 text-sm font-medium text-[#6B3A1F] hover:text-[#3E2723] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Reserve Tasting Bar
                  </button>
                </div>

                <div className="mt-10 pt-6 border-t border-[#DFD5C5] grid grid-cols-3 gap-4 max-w-md text-xs">
                  <div>
                    <span className="block text-[#736357]">Roast Cadence</span>
                    <span className="font-semibold text-[#1C1C1C]">Daily at 6:00 AM</span>
                  </div>
                  <div>
                    <span className="block text-[#736357]">Water Standard</span>
                    <span className="font-semibold text-[#1C1C1C] tabular-nums">93°C · 65 ppm</span>
                  </div>
                  <div>
                    <span className="block text-[#736357]">Cafe Pickup</span>
                    <span className="font-semibold text-[#1C1C1C] tabular-nums">Ready in 15m</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] lg:min-h-[460px] rounded-3xl overflow-hidden border border-[#C8913A]/20 bg-[#F5F0E6] shadow-[0_12px_32px_-4px_rgba(62,39,35,0.08)]">
                  <ResilientImage
                    src={HERO_IMAGE}
                    alt="Handcrafted ceramic V60 pour-over carafe and stoneware coffee cup on travertine bar"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            <section aria-labelledby="daily-selection-heading" className="space-y-7">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div>
                  <p className="text-xs font-medium text-[#815600] mb-1">
                    Curated Bar, Bakery &amp; Roastery Menu
                  </p>
                  <h2
                    id="daily-selection-heading"
                    className="font-serif text-3xl font-semibold text-[#1C1C1C]"
                  >
                    Daily Brew &amp; Fresh Roasts
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    className="inline-flex items-center p-1 rounded-full bg-[#FFFDF9] border border-[#DFD5C5]"
                    role="tablist"
                    aria-label="Filter offerings"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Offerings' },
                        { id: 'brew', label: 'Cafe & Bakery' },
                        { id: 'bean', label: 'Whole Beans' },
                      ] as const
                    ).map((tab) => {
                      const active = homeFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setHomeFilter(tab.id)}
                          className={`px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#3E2723] text-[#FFFDF9]'
                              : 'text-[#52443D] hover:text-[#1C1C1C]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7">
                {filteredCatalog.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                    onQuickAdd={handleQuickAdd}
                    isFavorite={favoriteIds.includes(product.id)}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
            </section>

            <section
              aria-labelledby="origin-spotlight-heading"
              className="card-sanctuary rounded-3xl p-6 md:p-10"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 aspect-[4/3] rounded-2xl overflow-hidden bg-[#F5F0E6]">
                  <ResilientImage
                    src={primaryStory.image}
                    alt={primaryStory.farmName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <p className="text-xs font-medium text-[#815600]">
                    Origin Spotlight · {primaryStory.country} · {primaryStory.elevation}
                  </p>
                  <h2
                    id="origin-spotlight-heading"
                    className="font-serif text-3xl font-semibold text-[#1C1C1C]"
                  >
                    {primaryStory.farmName}
                  </h2>
                  <p className="text-sm md:text-base text-[#52443D] leading-relaxed">
                    {primaryStory.producerNote}
                  </p>
                  <p className="text-xs font-medium text-[#6B3A1F]">
                    {primaryStory.cuppingProfile}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    {primaryStoryProduct && (
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(primaryStoryProduct)}
                        className="px-6 py-3 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-medium hover:bg-[#4D2814] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Order {primaryStory.country} Lot
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleNavigate('origins')}
                      className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-sm font-medium text-[#3E2723] hover:bg-[#F5E6D3]/45 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Origins &amp; Brew Guide</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {(activeScreen === 'brew' || activeScreen === 'beans') && (
          <div className="space-y-8 md:space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#DFD5C5]">
              <div className="max-w-xl">
                <p className="text-xs font-medium text-[#6B3A1F] mb-1.5">
                  {activeScreen === 'brew'
                    ? 'Handcrafted Pour-Overs, Espresso & Morning Bakery'
                    : 'Whole Bean Single-Origin Micro-Lots'}
                </p>
                <h1 className="font-serif text-4xl font-semibold text-[#1C1C1C]">
                  {activeScreen === 'brew' ? 'Cafe Menu' : 'Roast Beans Cellar'}
                </h1>
                <p className="mt-2.5 text-sm md:text-base text-[#52443D]">
                  {activeScreen === 'brew'
                    ? 'Prepared to order in stoneware, faceted glass, or baked fresh at 6:30 AM. Select any item to customize size, milk, or extras.'
                    : 'Sealed with one-way aroma valves hours after leaving our cast-iron cooling tray. Available whole bean or ground to your brewer.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#736357] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search notes, pastry, origin..."
                    aria-label="Search coffee offerings"
                    className="w-full sm:w-64 pl-10 pr-4 py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#3E2723]/15 text-sm text-[#1C1C1C] placeholder:text-[#736357] focus:border-[#C8913A]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All Profiles' },
                    { id: 'light', label: 'Light Roast' },
                    { id: 'medium', label: 'Medium / Golden' },
                    { id: 'dark', label: 'Medium-Dark' },
                  ] as const
                ).map((item) => {
                  const active = roastFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRoastFilter(item.id)}
                      className={`px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#3E2723] text-[#FFFDF9]'
                          : 'bg-[#FFFDF9] border border-[#3E2723]/12 text-[#1C1C1C] hover:border-[#C8913A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-[#736357] tabular-nums">
                Showing {filteredCatalog.length}{' '}
                {filteredCatalog.length === 1 ? 'offering' : 'offerings'}
              </span>
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="card-sanctuary rounded-3xl p-12 text-center">
                <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">
                  No matching offerings found
                </h2>
                <p className="text-sm text-[#52443D] mt-2">
                  Try clearing your search term or selecting all roast profiles.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setRoastFilter('all');
                  }}
                  className="mt-5 px-5 py-2.5 rounded-full border border-[#C8913A] text-xs font-semibold text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7">
                {filteredCatalog.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                    onQuickAdd={handleQuickAdd}
                    isFavorite={favoriteIds.includes(product.id)}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeScreen === 'origins' && <OriginsView onSelectProduct={setSelectedProduct} />}

        {activeScreen === 'visit' && (
          <VisitView
            initialOrderLookup={lookupOrderNumber}
            recentOrderNumbers={recentOrders}
            onNavigate={handleNavigate}
          />
        )}
      </main>

      <footer className="border-t border-[#DFD5C5] bg-[#F5F0E6]/75 pb-20 md:pb-0">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 lg:px-10 py-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-2">
            <span className="font-serif text-xl font-semibold text-[#3E2723] block">
              Groundwork Coffee
            </span>
            <p className="text-xs text-[#52443D] leading-relaxed max-w-sm">
              412 Valencia Street &amp; Pier 1 Embarcadero · San Francisco. Open daily for pour-over
              service, morning pastries, and small-batch whole bean pickups.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <span className="block text-xs font-semibold text-[#1C1C1C]">Roastery Links</span>
            <nav className="flex flex-col gap-2 text-xs font-medium text-[#52443D]" aria-label="Footer Navigation">
              <a href="/menu" onClick={(e) => handleFooterLink(e, 'brew')} className="hover:text-[#3E2723] w-fit">
                Cafe Menu
              </a>
              <a href="/roasts" onClick={(e) => handleFooterLink(e, 'beans')} className="hover:text-[#3E2723] w-fit">
                Roast Beans
              </a>
              <a href="/origins" onClick={(e) => handleFooterLink(e, 'origins')} className="hover:text-[#3E2723] w-fit">
                Origins &amp; Brew Guide
              </a>
              <a href="/visit" onClick={(e) => handleFooterLink(e, 'visit')} className="hover:text-[#3E2723] w-fit">
                Locations, Tastings &amp; Order Status
              </a>
            </nav>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <span className="block text-xs font-semibold text-[#1C1C1C]">Roaster Dispatch</span>
            <p className="text-xs text-[#52443D]">
              Receive harvest notes when new micro-lots leave the drum.
            </p>
            <form onSubmit={handleNewsletterSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email for Roaster Dispatch"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-[#FFFDF9] border border-[#DFD5C5] text-xs text-[#1C1C1C]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join
              </button>
            </form>
            {newsletterStatus && (
              <p
                className={`text-xs ${
                  newsletterStatus.type === 'success' ? 'text-[#3E2723]' : 'text-[#BA1A1A]'
                }`}
              >
                {newsletterStatus.text}
              </p>
            )}
          </div>
        </div>
      </footer>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-5 md:right-8 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-medium shadow-[0_12px_32px_rgba(39,19,16,0.22)]"
        >
          <Check className="w-4 h-4 text-[#C8913A]" strokeWidth={2.25} />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="underline underline-offset-2 text-[#F5E6D3] hover:text-white ml-1 cursor-pointer"
          >
            View Bag
          </button>
        </div>
      )}

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToBag={addCustomizedItem}
      />

      <CartDrawer
        isOpen={isBagOpen}
        onClose={() => setIsBagOpen(false)}
        items={cartItems}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearBag={() => setCartItems([])}
        onOrderConfirmed={handleOrderConfirmed}
        onTrackOrder={handleTrackOrder}
      />

      <AiConciergeDrawer
        isOpen={isConciergeOpen}
        onClose={() => setIsConciergeOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </FirebaseErrorBoundary>
  );
}
