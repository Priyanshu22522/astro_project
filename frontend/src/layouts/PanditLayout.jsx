import { NavLink, Outlet, useNavigate } from 'react-router';
import {
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge } from '../components/ui/Primitives';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';

const panditNav = [
  { to: '/pandit', key: 'pandit.dashboard', icon: LayoutDashboard, end: true },
  { to: '/pandit/consultations', key: 'pandit.consultations', icon: CalendarClock },
  { to: '/pandit/earnings', key: 'pandit.earnings', icon: Wallet },
  { to: '/pandit/profile', key: 'pandit.profile', icon: User },
];

export default function PanditLayout() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10">
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <aside className="w-full md:w-64 shrink-0 border border-[#dbbc8244] bg-[#15171d] p-5 space-y-5">
          <div className="pb-4 border-b border-[#dbbc8224]">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69] flex items-center gap-1.5">
              <Sparkles className="h-3 w-3" /> {t('pandit.portal')}
            </p>
            <h2 className="font-serif-display text-2xl text-[#f0ece4] mt-1 truncate">
              {user?.name || 'Pandit'}
            </h2>
            <p className="text-xs text-[#88837a] truncate mt-0.5">{user?.email || user?.phone}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <StatusBadge tone="gold">Pandit / Astrologer</StatusBadge>
            </div>
            <div className="mt-3">
              <LanguageSwitcher compact />
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Pandit navigation">
            {panditNav.map(({ to, key, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 text-xs tracking-[0.06em] transition-colors ${
                    isActive
                      ? 'bg-[#d3ac691c] text-[#efd18e] border-l-2 border-[#efd18e]'
                      : 'text-[#b0b2b9] hover:text-[#f0ece4] hover:bg-[#ffffff08]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                <span>{t(key)}</span>
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs text-[#efa2a0] border border-[#d97c7638] hover:bg-[#d97c7616] transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('acct.signout')}</span>
          </button>
        </aside>

        <section className="flex-1 min-w-0 w-full">
          <Outlet />
        </section>
      </div>
    </div>
  );
}
