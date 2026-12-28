import { NavLink, Outlet, useNavigate } from 'react-router';
import {
  CalendarClock,
  Gift,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/ui/Primitives';

const navItems = [
  { to: '/account', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/account/profile', label: 'Profile & Birth Details', icon: User },
  { to: '/account/kundli', label: 'My Kundli', icon: Sparkles },
  { to: '/account/chat', label: 'AI Consultation', icon: MessageSquare },
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/bookings', label: 'Bookings & Plans', icon: CalendarClock },
  { to: '/account/referrals', label: 'Referrals & Wallet', icon: Gift },
];

export default function AccountLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10">
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <aside className="w-full md:w-64 shrink-0 border border-[#dbbc8238] bg-[#15171d] p-5 space-y-5">
          <div className="pb-4 border-b border-[#dbbc8224]">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69]">My Sanctuary</p>
            <h2 className="font-serif-display text-2xl text-[#f0ece4] mt-1 truncate">
              {user?.name || 'Seeker'}
            </h2>
            <p className="text-xs text-[#88837a] truncate mt-0.5">{user?.email || user?.phone}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <StatusBadge tone="gold">{user?.role}</StatusBadge>
              {user?.emailVerified && <StatusBadge tone="success">Email Verified</StatusBadge>}
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Account navigation">
            {navItems.map(({ to, label, icon: Icon, end }) => (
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
                <span>{label}</span>
              </NavLink>
            ))}

            {(user?.role === 'admin' || user?.role === 'staff') && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 text-xs tracking-[0.06em] transition-colors mt-2 border-t border-[#dbbc8224] pt-3 ${
                    isActive
                      ? 'bg-[#d3ac691c] text-[#efd18e]'
                      : 'text-[#d3ac69] hover:text-[#efd18e]'
                  }`
                }
              >
                <Shield className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                <span>Admin Panel</span>
              </NavLink>
            )}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs text-[#efa2a0] border border-[#d97c7638] hover:bg-[#d97c7616] transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </aside>

        <section className="flex-1 min-w-0 w-full">
          <Outlet />
        </section>
      </div>
    </div>
  );
}
