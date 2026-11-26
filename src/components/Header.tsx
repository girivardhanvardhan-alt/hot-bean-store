import type { MouseEvent } from 'react';
import {
  ShoppingBag,
  Coffee,
  Compass,
  Flame,
  Home,
  MapPin,
  Sparkles,
  LogIn,
  LogOut,
} from 'lucide-react';
import { NavScreen } from '../data/coffeeData';
import { useAuth } from './AuthContext';

interface HeaderProps {
  activeScreen: NavScreen;
  onNavigate: (screen: NavScreen) => void;
  bagCount: number;
  onOpenBag: () => void;
  onOpenConcierge: () => void;
}

export const SCREEN_PATHS: Record<NavScreen, string> = {
  home: '/',
  brew: '/menu',
  beans: '/roasts',
  origins: '/origins',
  visit: '/visit',
};

const NAV_ITEMS: { id: NavScreen; label: string; href: string }[] = [
  { id: 'home', label: 'Home', href: '/' },
  { id: 'brew', label: 'Cafe Menu', href: '/menu' },
  { id: 'beans', label: 'Roast Beans', href: '/roasts' },
  { id: 'origins', label: 'Origins', href: '/origins' },
  { id: 'visit', label: 'Visit & Reserve', href: '/visit' },
];

export function Header({
  activeScreen,
  onNavigate,
  bagCount,
  onOpenBag,
  onOpenConcierge,
}: HeaderProps) {
  const { user, authBusy, signInWithGoogle, signOutUser } = useAuth();

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, screen: NavScreen) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(screen);
  };

  const firstName = user?.displayName?.split(/\s+/)[0] || 'Member';

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#FFFDF9]/92 backdrop-blur-md border-b border-[#F5E6D3]">
        <div className="max-w-[1280px] mx-auto px-4 md:px-8 lg:px-10 h-14 md:h-[72px] flex items-center justify-between gap-3 lg:gap-6">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, 'home')}
            className="font-serif text-lg sm:text-xl md:text-2xl font-semibold tracking-tight text-[#3E2723] whitespace-nowrap shrink-0 hover:text-[#6B3A1F] transition-colors"
          >
            Groundwork Coffee
          </a>

          <nav
            className="hidden md:flex items-center gap-5 lg:gap-7"
            aria-label="Primary Navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => handleLinkClick(e, item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive ? 'text-[#3E2723]' : 'text-[#52443D] hover:text-[#3E2723]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-0.5 rounded-full transition-opacity ${
                      isActive ? 'bg-[#C8913A] opacity-100' : 'opacity-0'
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenConcierge}
              aria-label="Ask Barista Concierge"
              className="inline-flex items-center gap-1.5 px-3 md:px-4 py-2 rounded-full border border-[#C8913A]/60 bg-[#FAF6EF] text-[#3E2723] text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#F5E6D3]/60 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#815600]" strokeWidth={1.9} />
              <span className="hidden sm:inline">Ask Barista</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                disabled={authBusy}
                title={`Signed in as ${user.email || firstName}. Click to sign out.`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#DFD5C5] bg-[#FFFDF9] text-[#3E2723] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:border-[#C8913A] transition-colors"
              >
                <span className="hidden lg:inline">{firstName}</span>
                <LogOut className="w-3.5 h-3.5 text-[#736357]" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#DFD5C5] bg-[#FFFDF9] text-[#3E2723] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:border-[#C8913A] transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-[#6B3A1F]" strokeWidth={1.75} />
                <span className="hidden sm:inline">{authBusy ? 'Signing in...' : 'Sign In'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenBag}
              className="inline-flex items-center gap-1.5 px-3.5 md:px-5 py-2 md:py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#4D2814] hover:shadow-[0_6px_18px_rgba(62,39,35,0.2)] transition-all active:scale-[0.98]"
            >
              <ShoppingBag className="w-4 h-4 text-[#F5E6D3]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Order Bag</span>
              <span className="tabular-nums text-[#F5E6D3]">({bagCount})</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        className="md:hidden fixed bottom-3 left-3 right-3 z-40 rounded-full bg-[#FFFDF9]/95 backdrop-blur-md border border-[#F5E6D3] shadow-[0_-8px_24px_-4px_rgba(62,39,35,0.08)] px-2 h-14 flex items-center justify-around"
        aria-label="Mobile Navigation"
      >
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, 'home')}
          aria-current={activeScreen === 'home' ? 'page' : undefined}
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-full transition-colors ${
            activeScreen === 'home' ? 'text-[#3E2723]' : 'text-[#736357]'
          }`}
        >
          <Home
            className={`w-[18px] h-[18px] ${activeScreen === 'home' ? 'text-[#C8913A]' : ''}`}
            strokeWidth={activeScreen === 'home' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-medium leading-none">Home</span>
        </a>

        <a
          href="/menu"
          onClick={(e) => handleLinkClick(e, 'brew')}
          aria-current={activeScreen === 'brew' ? 'page' : undefined}
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-full transition-colors ${
            activeScreen === 'brew' ? 'text-[#3E2723]' : 'text-[#736357]'
          }`}
        >
          <Coffee
            className={`w-[18px] h-[18px] ${activeScreen === 'brew' ? 'text-[#C8913A]' : ''}`}
            strokeWidth={activeScreen === 'brew' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-medium leading-none">Menu</span>
        </a>

        <a
          href="/roasts"
          onClick={(e) => handleLinkClick(e, 'beans')}
          aria-current={activeScreen === 'beans' ? 'page' : undefined}
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-full transition-colors ${
            activeScreen === 'beans' ? 'text-[#3E2723]' : 'text-[#736357]'
          }`}
        >
          <Flame
            className={`w-[18px] h-[18px] ${activeScreen === 'beans' ? 'text-[#C8913A]' : ''}`}
            strokeWidth={activeScreen === 'beans' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-medium leading-none">Beans</span>
        </a>

        <a
          href="/origins"
          onClick={(e) => handleLinkClick(e, 'origins')}
          aria-current={activeScreen === 'origins' ? 'page' : undefined}
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-full transition-colors ${
            activeScreen === 'origins' ? 'text-[#3E2723]' : 'text-[#736357]'
          }`}
        >
          <Compass
            className={`w-[18px] h-[18px] ${activeScreen === 'origins' ? 'text-[#C8913A]' : ''}`}
            strokeWidth={activeScreen === 'origins' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-medium leading-none">Origins</span>
        </a>

        <a
          href="/visit"
          onClick={(e) => handleLinkClick(e, 'visit')}
          aria-current={activeScreen === 'visit' ? 'page' : undefined}
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-full transition-colors ${
            activeScreen === 'visit' ? 'text-[#3E2723]' : 'text-[#736357]'
          }`}
        >
          <MapPin
            className={`w-[18px] h-[18px] ${activeScreen === 'visit' ? 'text-[#C8913A]' : ''}`}
            strokeWidth={activeScreen === 'visit' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-medium leading-none">Visit</span>
        </a>
      </nav>
    </>
  );
}
