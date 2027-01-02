import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Menu, Shield, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from '../components/ui/Primitives';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import CartDrawer from '../components/shared/CartDrawer';
import ConsultationModal from '../components/shared/ConsultationModal';

export default function PublicLayout() {
  const { user, isAuthenticated } = useAuth();
  const { itemCount, openDrawer } = useCart();
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [consultOpen, setConsultOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('');
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();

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

  const openConsultation = (plan = '') => {
    setSelectedPlan(plan);
    setConsultOpen(true);
    setMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#111318] text-[#f0ece4] overflow-x-hidden">
      {/* Announcement Bar */}
      <div className="bg-[#17191f] border-b border-[#c9aa7233] text-[#d8c49f] text-[10px] sm:text-[11px] tracking-[0.08em] px-4 py-2 flex items-center justify-center gap-2 text-center">
        <span className="text-[#d3ac69]">✦</span>
        <span>{t('announce.text')}</span>
        <Link
          to="/#kundli"
          onClick={() => navigate('/#kundli')}
          className="text-[#efd18e] inline-flex items-center gap-1 ml-1 hover:underline"
        >
          {t('announce.cta')} <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 h-[82px] bg-[#131419f5] backdrop-blur-md border-b border-[#d3b9893d]">
        <div className="max-w-[1240px] h-full mx-auto px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="-mb-5 md:-mb-6">
            <BrandLogo />
          </div>

          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-8 text-[11px] uppercase tracking-[0.14em] text-[#d7d1c7]"
          >
            <a href="/#kundli" className="hover:text-[#efd18e] transition-colors">
              {t('nav.kundli')}
            </a>
            <Link to="/shop" className="hover:text-[#efd18e] transition-colors">
              {t('nav.shop')}
            </Link>
            <Link to="/plans" className="hover:text-[#efd18e] transition-colors">
              {t('nav.plans')}
            </Link>
            <a href="/#heritage" className="hover:text-[#efd18e] transition-colors">
              {t('nav.heritage')}
            </a>
            <button
              type="button"
              onClick={() => openConsultation('')}
              className="btn-outline-gold px-4 py-2.5 inline-flex items-center gap-2 cursor-pointer"
            >
              {t('nav.consult')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:block">
              <LanguageSwitcher compact />
            </div>
            {isAuthenticated ? (
              <div className="hidden sm:flex items-center gap-2">
                {(user?.role === 'admin' || user?.role === 'staff') && (
                  <Link
                    to="/admin"
                    className="px-3 py-2 text-[10px] uppercase tracking-[0.12em] border border-[#d3ac6955] text-[#efd18e] hover:bg-[#d3ac691c] inline-flex items-center gap-1.5"
                  >
                    <Shield className="h-3.5 w-3.5" /> {t('nav.admin')}
                  </Link>
                )}
                <Link
                  to={user?.role === 'pandit' ? '/pandit' : user?.role === 'admin' || user?.role === 'staff' ? '/admin' : '/account'}
                  className="px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#f0ece4] hover:text-[#efd18e] inline-flex items-center gap-1.5"
                >
                  <User className="h-4 w-4 text-[#d3ac69]" />
                  <span>{user?.name?.split(' ')[0] || t('nav.account')}</span>
                </Link>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#d7d1c7] hover:text-[#efd18e]"
                >
                  {t('nav.signin')}
                </Link>
                <Link to="/register" className="btn-gold px-4 py-2.5">
                  {t('nav.join')}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open shopping bag, ${itemCount} items`}
              className="relative p-2 text-[#e8dfd0] hover:text-[#efd18e] transition-colors cursor-pointer"
            >
              <ShoppingBag className="h-5 w-5" strokeWidth={1.6} />
              {itemCount > 0 && (
                <span className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full bg-[#efd18e] text-[#191510] text-[9px] font-semibold flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="lg:hidden p-2 text-[#e8dfd0] hover:text-[#efd18e] cursor-pointer"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {menuOpen && (
          <div className="lg:hidden bg-[#15171e] border-b border-[#dbbc8244] px-6 py-5 flex flex-col gap-3 text-xs uppercase tracking-[0.14em] text-[#d7d1c7]">
            <div className="pb-2">
              <LanguageSwitcher />
            </div>
            <a href="/#kundli" onClick={() => setMenuOpen(false)} className="py-1.5 hover:text-[#efd18e]">
              {t('nav.kundli')}
            </a>
            <Link to="/shop" onClick={() => setMenuOpen(false)} className="py-1.5 hover:text-[#efd18e]">
              {t('nav.shop')}
            </Link>
            <Link to="/plans" onClick={() => setMenuOpen(false)} className="py-1.5 hover:text-[#efd18e]">
              {t('nav.plans')}
            </Link>
            <a href="/#heritage" onClick={() => setMenuOpen(false)} className="py-1.5 hover:text-[#efd18e]">
              {t('nav.heritage')}
            </a>
            <button
              type="button"
              onClick={() => openConsultation('')}
              className="btn-outline-gold py-2.5 px-4 text-left inline-flex items-center justify-between mt-1"
            >
              {t('nav.consult')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <div className="pt-3 border-t border-[#dbbc822b] flex items-center gap-3">
              {isAuthenticated ? (
                <>
                  <Link to="/account" onClick={() => setMenuOpen(false)} className="btn-gold flex-1 text-center py-2.5">
                    Account
                  </Link>
                  {(user?.role === 'admin' || user?.role === 'staff') && (
                    <Link to="/admin" onClick={() => setMenuOpen(false)} className="btn-outline-gold flex-1 text-center py-2.5">
                      Admin
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="btn-outline-gold flex-1 text-center py-2.5">
                    Sign in
                  </Link>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="btn-gold flex-1 text-center py-2.5">
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet context={{ openConsultation }} />
      </main>

      {/* Footer */}
      <footer className="border-t border-[#dbbc8230] bg-[#0e1014] text-[#b0b2b9]">
        <div className="max-w-[1160px] mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <BrandLogo compact />
            <p className="text-sm leading-relaxed max-w-xs">
              {t('footer.tagline')}
            </p>
          </div>

          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
            <div className="space-y-2.5">
              <h4 className="text-[11px] uppercase tracking-[0.16em] text-[#efd18e] mb-3">{t('footer.explore')}</h4>
              <a href="/#kundli" className="block hover:text-[#efd18e]">{t('nav.kundli')}</a>
              <Link to="/shop" className="block hover:text-[#efd18e]">{t('footer.shop')}</Link>
              <Link to="/plans" className="block hover:text-[#efd18e]">{t('nav.plans')}</Link>
              <a href="/#heritage" className="block hover:text-[#efd18e]">{t('nav.heritage')}</a>
            </div>
            <div className="space-y-2.5">
              <h4 className="text-[11px] uppercase tracking-[0.16em] text-[#efd18e] mb-3">{t('footer.account')}</h4>
              <Link to="/login" className="block hover:text-[#efd18e]">{t('nav.signin')}</Link>
              <Link to="/register" className="block hover:text-[#efd18e]">{t('footer.createAccount')}</Link>
              <Link to="/pandit/register" className="block hover:text-[#efd18e]">{t('authChoice.panditLink')}</Link>
              <Link to="/account" className="block hover:text-[#efd18e]">{t('footer.dashboard')}</Link>
              <button
                type="button"
                onClick={() => openConsultation('')}
                className="block text-left hover:text-[#efd18e] cursor-pointer"
              >
                {t('footer.consultations')}
              </button>
            </div>
            <div className="col-span-2 sm:col-span-1 space-y-2.5">
              <h4 className="text-[11px] uppercase tracking-[0.16em] text-[#efd18e] mb-3">{t('footer.noteTitle')}</h4>
              <p className="text-xs leading-relaxed text-[#88837a]">
                {t('footer.note')}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[#dbbc8220] px-6 py-5 max-w-[1160px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#88837a]">
          <span>© {new Date().getFullYear()} Nakshatra Aura</span>
          <span>
            {t('footer.madeWith')} <span className="text-[#d3ac69]">✦</span>
          </span>
          <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="hover:text-[#efd18e]">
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
    </div>
  );
}
