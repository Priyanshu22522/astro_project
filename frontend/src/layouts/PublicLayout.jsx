import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Menu,
  Moon,
  Shield,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/ui/Primitives';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import CartDrawer from '../components/shared/CartDrawer';
import ConsultationModal from '../components/shared/ConsultationModal';
import NotificationBell from '../components/shared/NotificationBell';
import FloatingChatbot from '../components/shared/FloatingChatbot';
import PromoPopup from '../components/shared/PromoPopup';

const NAV_DROPDOWNS = [
  {
    id: 'consultations',
    labelKey: 'nav.consultations',
    fallback: 'Consultations',
    items: [
      { label: 'Talk to Astrologers', to: '/astrologers' },
      { label: 'AI Astrology Chat', to: '/account/chat' },
      { label: 'Book a Consultation', to: '/astrologers' },
      { label: 'Membership Plans', to: '/plans' },
    ],
  },
  {
    id: 'horoscope',
    labelKey: 'nav.horoscope',
    fallback: 'Horoscope',
    items: [
      { label: 'Daily Guidance', to: '/account/chat' },
      { label: 'Birth Chart Summary', to: '/#kundli' },
      { label: 'My Kundli', to: '/account/kundli' },
    ],
  },
  {
    id: 'free-services',
    labelKey: 'nav.freeServices',
    fallback: 'Free Services',
    items: [
      { label: 'Free Kundli Study', to: '/#kundli' },
      { label: '2 Free AI Questions', to: '/account/chat' },
      { label: 'Explore Astrologers', to: '/astrologers' },
    ],
  },
  {
    id: 'calculators',
    labelKey: 'nav.calculators',
    fallback: 'Calculators',
    items: [
      { label: 'Vedic Birth Chart', to: '/#kundli' },
      { label: 'Rashi & Nakshatra', to: '/account/kundli' },
    ],
  },
  {
    id: 'panchang',
    labelKey: 'nav.panchang',
    fallback: 'Panchang',
    items: [
      { label: 'Our Heritage', to: '/#heritage' },
      { label: 'How It Works', to: '/#how-it-works' },
    ],
  },
];

export default function PublicLayout() {
  const { user, isAuthenticated } = useAuth();
  const { itemCount, openDrawer } = useCart();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [consultOpen, setConsultOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('');
  const navRef = useRef(null);
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();

  const isLight = theme === 'light';

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const openConsultation = (plan = '') => {
    setSelectedPlan(plan);
    setConsultOpen(true);
    setMenuOpen(false);
  };

  const handleTalkNow = () => {
    navigate(isAuthenticated ? '/astrologers' : '/login');
    setMenuOpen(false);
  };

  const profileTarget =
    user?.role === 'pandit'
      ? '/pandit'
      : user?.role === 'admin' || user?.role === 'staff'
        ? '/admin'
        : '/account';

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden transition-colors duration-200 ${
        isLight ? 'bg-[#fdfaf2] text-[#1f1a12]' : 'bg-[#111318] text-[#f0ece4]'
      }`}
    >
      {/* Top Announcement Strip */}
      <div
        className={`text-[10px] sm:text-[11px] tracking-[0.06em] px-4 py-1.5 flex items-center justify-center gap-2 text-center border-b ${
          isLight
            ? 'bg-[#fff7dc] border-[#eadbb2] text-[#6d5319]'
            : 'bg-[#17191f] border-[#c9aa7233] text-[#d8c49f]'
        }`}
      >
        <span className="text-[#d3ac69]">✦</span>
        <span>{t('announce.text')}</span>
        <Link
          to="/#kundli"
          onClick={() => navigate('/#kundli')}
          className={`inline-flex items-center gap-1 ml-1 font-medium hover:underline ${
            isLight ? 'text-[#9a6b0d]' : 'text-[#efd18e]'
          }`}
        >
          {t('announce.cta')} <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Modern Sticky Navbar (inspired by reference screenshot #2) */}
      <header
        ref={navRef}
        className={`sticky top-0 z-30 h-[76px] backdrop-blur-md border-b transition-colors ${
          isLight
            ? 'bg-[#fffdf8f5] border-[#eadec2] shadow-[0_2px_18px_rgba(32,24,12,0.05)]'
            : 'bg-[#131419f5] border-[#d3b9893d] shadow-[0_4px_24px_rgba(0,0,0,0.3)]'
        }`}
      >
        <div className="max-w-[1340px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* LEFT: Logo & Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="scale-[0.72] -my-5 -ml-2">
              <BrandLogo compact />
            </div>
            <span
              className={`font-serif-display text-lg sm:text-xl font-semibold tracking-tight hidden sm:inline ${
                isLight ? 'text-[#1e180f]' : 'text-[#f0ece4]'
              }`}
            >
              Nakshatra Aura
            </span>
          </Link>

          {/* CENTER: Dropdown Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden xl:flex items-center gap-5 text-[13px] font-medium"
          >
            {NAV_DROPDOWNS.map((dd) => {
              const isOpen = openDropdown === dd.id;
              return (
                <div
                  key={dd.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(dd.id)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(isOpen ? null : dd.id)}
                    aria-expanded={isOpen}
                    className={`inline-flex items-center gap-1 py-2 transition-colors cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'text-[#352b1b] hover:text-[#b27b10]'
                        : 'text-[#ded8cc] hover:text-[#efd18e]'
                    }`}
                  >
                    <span>{t(dd.labelKey, dd.fallback)}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.14 }}
                        className={`absolute left-0 top-full pt-1 w-52 z-50`}
                      >
                        <div
                          className={`rounded-xl border shadow-2xl py-1.5 overflow-hidden ${
                            isLight
                              ? 'bg-white border-[#e8dac0] text-[#261f14]'
                              : 'bg-[#161923] border-[#dbbc8244] text-[#f0ece4]'
                          }`}
                        >
                          {dd.items.map((item) => (
                            <Link
                              key={item.label}
                              to={item.to}
                              onClick={() => setOpenDropdown(null)}
                              className={`block px-4 py-2 text-xs transition-colors ${
                                isLight
                                  ? 'hover:bg-[#fff6dc] hover:text-[#7c560d]'
                                  : 'hover:bg-[#d3ac691c] hover:text-[#efd18e]'
                              }`}
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}

            <Link
              to="/shop"
              className={`py-2 whitespace-nowrap transition-colors ${
                isLight
                  ? 'text-[#352b1b] hover:text-[#b27b10]'
                  : 'text-[#ded8cc] hover:text-[#efd18e]'
              }`}
            >
              {t('nav.shop', 'Shop')}
            </Link>
          </nav>

          {/* RIGHT: Theme Toggle, Language Dropdown, Profile, Bag, Talk Now CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              title={isLight ? 'Dark Mode' : 'Light Mode'}
              className={`h-9 w-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'border-[#e6d7b8] bg-white text-[#8c6620] hover:bg-[#fff5d6]'
                  : 'border-[#dbbc8244] bg-[#161820] text-[#efd18e] hover:border-[#efd18e]'
              }`}
            >
              {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <LanguageSwitcher compact light={isLight} />

            {isAuthenticated && <NotificationBell />}

            {(user?.role === 'admin' || user?.role === 'staff') && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex h-9 w-9 rounded-full border border-[#d3ac6955] text-[#efd18e] items-center justify-center hover:bg-[#d3ac691c]"
                title="Admin Console"
                aria-label="Admin Console"
              >
                <Shield className="h-4 w-4" />
              </Link>
            )}

            <Link
              to={isAuthenticated ? profileTarget : '/login'}
              aria-label={isAuthenticated ? 'Open account' : 'Sign in'}
              title={isAuthenticated ? user?.name || 'Account' : 'Sign in'}
              className={`h-9 w-9 rounded-full border flex items-center justify-center transition-colors ${
                isLight
                  ? 'border-[#e6d7b8] bg-white text-[#5d4b2d] hover:border-[#c9a050]'
                  : 'border-[#dbbc8244] bg-[#161820] text-[#efd18e] hover:border-[#efd18e]'
              }`}
            >
              <User className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open shopping bag, ${itemCount} items`}
              className={`relative h-9 w-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'border-[#e6d7b8] bg-white text-[#5d4b2d] hover:border-[#c9a050]'
                  : 'border-[#dbbc8244] bg-[#161820] text-[#f0ece4] hover:border-[#efd18e]'
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-[#e0b22c] text-[#17130c] text-[9px] font-bold flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleTalkNow}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f7d84e] via-[#f0c83b] to-[#e0b22c] px-4 py-2 text-xs font-semibold text-[#1a1409] shadow-[0_6px_18px_rgba(224,178,44,0.35)] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
            >
              <span>{t('nav.talkNow', 'Talk now')}</span>
              <span className="h-3.5 w-px bg-[#1a1409]/25 hidden md:inline-block" />
              <span className="font-normal hidden md:inline">{t('nav.firstChatFree', 'First Chat Free')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className={`xl:hidden p-2 rounded-lg cursor-pointer ${
                isLight ? 'text-[#2e2415]' : 'text-[#e8dfd0]'
              }`}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className={`xl:hidden overflow-hidden border-b px-5 py-4 space-y-3 text-sm ${
                isLight
                  ? 'bg-[#fffdf7] border-[#e6d7b8] text-[#2c2315]'
                  : 'bg-[#15171e] border-[#dbbc8244] text-[#d7d1c7]'
              }`}
            >
              <div className="grid grid-cols-2 gap-2">
                <Link to="/astrologers" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.consultations', 'Consultations')}
                </Link>
                <a href="/#kundli" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.horoscope', 'Horoscope')}
                </a>
                <Link to="/account/chat" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.freeServices', 'Free Services')}
                </Link>
                <Link to="/account/kundli" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.calculators', 'Calculators')}
                </Link>
                <Link to="/shop" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.shop', 'Shop')}
                </Link>
                <Link to="/plans" onClick={() => setMenuOpen(false)} className="py-2 font-medium hover:text-[#d3ac69]">
                  {t('nav.plans', 'Plans')}
                </Link>
              </div>

              <div className="pt-2 border-t border-[#dbbc822b] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTalkNow}
                  className="flex-1 rounded-full bg-gradient-to-r from-[#f7d84e] to-[#e0b22c] py-2.5 text-center text-xs font-semibold text-[#1a1409]"
                >
                  {t('nav.talkNow', 'Talk now')} · {t('nav.firstChatFree', 'First Chat Free')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        <Outlet context={{ openConsultation }} />
      </main>

      {/* Footer */}
      <footer
        className={`border-t ${
          isLight
            ? 'border-[#e6d7b8] bg-[#f7f1e1] text-[#5e523d]'
            : 'border-[#dbbc8230] bg-[#0e1014] text-[#b0b2b9]'
        }`}
      >
        <div className="max-w-[1160px] mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <BrandLogo compact />
            <p className="text-sm leading-relaxed max-w-xs">{t('footer.tagline')}</p>
          </div>

          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
            <div className="space-y-2.5">
              <h4 className={`text-[11px] uppercase tracking-[0.16em] mb-3 ${isLight ? 'text-[#8a6116]' : 'text-[#efd18e]'}`}>
                {t('footer.explore')}
              </h4>
              <a href="/#kundli" className="block hover:text-[#d3ac69]">{t('nav.kundli')}</a>
              <Link to="/astrologers" className="block hover:text-[#d3ac69]">{t('nav.astrologers', 'Astrologers')}</Link>
              <Link to="/shop" className="block hover:text-[#d3ac69]">{t('footer.shop')}</Link>
              <Link to="/plans" className="block hover:text-[#d3ac69]">{t('nav.plans')}</Link>
            </div>
            <div className="space-y-2.5">
              <h4 className={`text-[11px] uppercase tracking-[0.16em] mb-3 ${isLight ? 'text-[#8a6116]' : 'text-[#efd18e]'}`}>
                {t('footer.account')}
              </h4>
              <Link to="/login" className="block hover:text-[#d3ac69]">{t('nav.signin')}</Link>
              <Link to="/register" className="block hover:text-[#d3ac69]">{t('footer.createAccount')}</Link>
              <Link to="/pandit/register" className="block hover:text-[#d3ac69]">{t('authChoice.panditLink')}</Link>
              <Link to="/admin/login" className="block hover:text-[#d3ac69]">Admin Login</Link>
            </div>
            <div className="col-span-2 sm:col-span-1 space-y-2.5">
              <h4 className={`text-[11px] uppercase tracking-[0.16em] mb-3 ${isLight ? 'text-[#8a6116]' : 'text-[#efd18e]'}`}>
                {t('footer.noteTitle')}
              </h4>
              <p className="text-xs leading-relaxed opacity-80">{t('footer.note')}</p>
            </div>
          </div>
        </div>

        <div
          className={`border-t px-6 py-5 max-w-[1160px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs opacity-80 ${
            isLight ? 'border-[#e6d7b8]' : 'border-[#dbbc8220]'
          }`}
        >
          <span>© {new Date().getFullYear()} Nakshatra Aura</span>
          <span>
            {t('footer.madeWith')} <span className="text-[#d3ac69]">✦</span>
          </span>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="hover:text-[#d3ac69]"
          >
            {t('footer.backTop')}
          </a>
        </div>
      </footer>

      <CartDrawer />
      <ConsultationModal
        isOpen={consultOpen}
        selectedPlan={selectedPlan}
        onClose={() => setConsultOpen(false)}
      />
      <FloatingChatbot />
      {pathname === '/' && <PromoPopup />}
    </div>
  );
}
