import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import {
  Activity,
  BarChart3,
  Coins,
  CreditCard,
  Crown,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo, StatusBadge } from '../components/ui/Primitives';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import NotificationBell from '../components/shared/NotificationBell';

const NAV_ITEMS = [
  { to: '/admin', end: true, icon: LayoutDashboard, key: 'admin.nav.overview', fallback: 'Overview' },
  { to: '/admin/users', icon: Users, key: 'admin.nav.customers', fallback: 'Customers' },
  { to: '/admin/pandits', icon: Sparkles, key: 'admin.nav.pandits', fallback: 'Pandit Verification' },
  { to: '/admin/payments', icon: CreditCard, key: 'admin.nav.payments', fallback: 'Payments' },
  { to: '/admin/subscriptions', icon: Crown, key: 'admin.nav.subscriptions', fallback: 'Subscriptions' },
  { to: '/admin/wallets', icon: Coins, key: 'admin.nav.wallets', fallback: 'Wallets' },
  { to: '/admin/consultations', icon: MessageSquare, key: 'admin.nav.consultations', fallback: 'Consultations' },
  { to: '/admin/analytics', icon: BarChart3, key: 'admin.nav.analytics', fallback: 'Analytics' },
  { to: '/admin/logs', icon: Activity, key: 'admin.nav.logs', fallback: 'Activity Logs' },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const renderLinks = () => (
    <nav className="flex flex-col gap-1 px-3 py-4" aria-label="Admin navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 text-xs uppercase tracking-[0.1em] transition-colors rounded-sm ${
                isActive
                  ? 'bg-[#d3ac6922] text-[#efd18e] border-l-2 border-[#efd18e]'
                  : 'text-[#b0b2b9] hover:text-[#f0ece4] hover:bg-[#ffffff06]'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(item.key, item.fallback)}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#0f1116] text-[#f0ece4] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 border-r border-[#dbbc822b] bg-[#13151b] sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-[#dbbc8224] flex items-center gap-3">
          <div className="scale-75 -my-4 -ml-2">
            <BrandLogo compact />
          </div>
        </div>
        <div className="px-5 py-3 border-b border-[#dbbc821c] flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69] flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" /> {t('admin.console', 'Admin Console')}
          </span>
          <StatusBadge tone="gold">{user?.role}</StatusBadge>
        </div>
        <div className="flex-1 overflow-y-auto">{renderLinks()}</div>
        <div className="p-4 border-t border-[#dbbc8224] space-y-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 text-xs text-[#b0b2b9] hover:text-[#efd18e]"
          >
            <ExternalLink className="h-3.5 w-3.5" /> View Main Site
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#efa2a0] hover:bg-[#d97c7614] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> {t('acct.signout', 'Sign out')}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#13151b] border-r border-[#dbbc8236] flex flex-col h-full">
            <div className="px-4 py-4 border-b border-[#dbbc8224] flex items-center justify-between">
              <span className="text-xs uppercase tracking-[0.16em] text-[#efd18e] flex items-center gap-2">
                <Shield className="h-4 w-4" /> Admin Console
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e]"
                aria-label="Close sidebar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderLinks()}</div>
            <div className="p-4 border-t border-[#dbbc8224]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#efa2a0]"
              >
                <LogOut className="h-4 w-4" /> {t('acct.signout', 'Sign out')}
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 border-b border-[#dbbc822b] bg-[#13151bf0] backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-[#b0b2b9] hover:text-[#efd18e]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate">
              <p className="text-xs text-[#f0ece4] font-medium truncate">
                {user?.name || 'Administrator'}
              </p>
              <p className="text-[11px] text-[#88837a] truncate">{user?.email || user?.phone}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <LanguageSwitcher compact />
            <NotificationBell />
            <button
              type="button"
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#b0b2b9] hover:text-[#efa2a0] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> {t('acct.signout', 'Sign out')}
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1380px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
