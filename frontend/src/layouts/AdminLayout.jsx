import { Link, NavLink, Outlet } from 'react-router';
import { ArrowLeft, Shield, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo, StatusBadge } from '../components/ui/Primitives';

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#111318] text-[#f0ece4]">
      <header className="border-b border-[#dbbc8238] bg-[#14161c] px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="scale-75 -my-4">
            <BrandLogo compact />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69] flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5" /> Admin Console
            </p>
            <p className="text-xs text-[#b0b2b9]">{user?.email || user?.phone}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge tone="gold">{user?.role}</StatusBadge>
          <Link
            to="/account"
            className="text-xs text-[#b0b2b9] hover:text-[#efd18e] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to account
          </Link>
        </div>
      </header>

      <div className="max-w-[1240px] mx-auto px-6 py-8 flex flex-col md:flex-row gap-8">
        <nav className="w-full md:w-52 shrink-0 flex flex-col gap-1" aria-label="Admin navigation">
          <NavLink
            to="/admin"
            end
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2.5 text-xs uppercase tracking-[0.1em] ${
                isActive
                  ? 'bg-[#d3ac691c] text-[#efd18e] border-l-2 border-[#efd18e]'
                  : 'text-[#b0b2b9] hover:text-[#f0ece4]'
              }`
            }
          >
            <Users className="h-4 w-4" /> Users
          </NavLink>
        </nav>

        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
