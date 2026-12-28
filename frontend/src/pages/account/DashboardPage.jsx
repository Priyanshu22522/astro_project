import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as usersApi from '../../api/users';
import { formatDateIST, formatDateTimeIST } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['me', 'dashboard'],
    queryFn: usersApi.getDashboard,
  });

  if (isLoading) return <Spinner label="Loading your sanctuary…" />;

  if (isError) {
    return (
      <div className="border border-[#d97c7655] bg-[#d97c7614] p-6 space-y-3">
        <p className="text-sm text-[#efa2a0]">{error?.message || 'Could not load dashboard.'}</p>
        <button type="button" onClick={() => refetch()} className="btn-outline-gold px-4 py-2 cursor-pointer">
          Try again
        </button>
      </div>
    );
  }

  const { user, birthProfile, profileComplete, summary } = data;

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(summary.referralCode);
      toast.success('Referral code copied!');
    } catch {
      toast.error('Could not copy automatically.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#dbbc822b] pb-6">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Personal Dashboard
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
            Namaste, <em className="italic text-[#efd18e]">{user?.name || 'Seeker'}.</em>
          </h1>
          <p className="text-xs text-[#88837a] mt-1">
            Last login: {formatDateTimeIST(user?.lastLoginAt)} · Live from Neon PostgreSQL
          </p>
        </div>
        <StatusBadge tone={profileComplete ? 'success' : 'gold'}>
          {profileComplete ? 'Profile Complete' : 'Profile Incomplete'}
        </StatusBadge>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#b0b2b9] flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#d3ac69]" /> Saved Addresses
          </p>
          <p className="font-serif-display text-4xl text-[#efd18e]">{summary.addressCount}</p>
          <Link to="/account/profile" className="text-xs text-[#b0b2b9] hover:text-[#efd18e] inline-flex items-center gap-1 pt-1">
            Manage addresses <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#b0b2b9] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#d3ac69]" /> Active Sessions
          </p>
          <p className="font-serif-display text-4xl text-[#efd18e]">{summary.activeSessionCount}</p>
          <p className="text-xs text-[#88837a] pt-1">Protected via rotating refresh tokens</p>
        </div>

        <div className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#b0b2b9] flex items-center gap-1.5">
            <Gift className="h-3.5 w-3.5 text-[#d3ac69]" /> Referrals Joined
          </p>
          <p className="font-serif-display text-4xl text-[#efd18e]">{summary.referralCount}</p>
          <div className="flex items-center gap-2 pt-1">
            <code className="text-xs text-[#efd18e] bg-[#d3ac6914] px-2 py-0.5">{summary.referralCode}</code>
            <button
              type="button"
              onClick={copyReferral}
              aria-label="Copy referral code"
              className="text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Birth Profile Card */}
      <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#d3ac69]" /> Saved Birth Details
          </h2>
          <Link to="/account/profile" className="text-xs uppercase tracking-[0.12em] text-[#efd18e] hover:underline">
            {birthProfile ? 'Edit details' : 'Add details'}
          </Link>
        </div>

        {birthProfile ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-[#dbbc8224] text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Date of birth</p>
              <p className="text-[#f0ece4] mt-1">{formatDateIST(birthProfile.dob)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Time of birth</p>
              <p className="text-[#f0ece4] mt-1">{birthProfile.birthTime || 'Unknown'}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Birthplace & Timezone</p>
              <p className="text-[#f0ece4] mt-1">
                {birthProfile.placeName}{' '}
                <span className="text-xs text-[#b0b2b9]">({birthProfile.timezone})</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="pt-2 border-t border-[#dbbc8224] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#b0b2b9]">
              Add your birth date, time, and city to save your Vedic birth profile in PostgreSQL.
            </p>
            <Link to="/account/profile" className="btn-gold px-5 py-2.5 shrink-0 inline-flex items-center gap-2">
              Add birth details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* Account Verification Checklist */}
      <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-3">
        <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
          <User className="h-5 w-5 text-[#d3ac69]" /> Account Readiness
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
          <div className="border border-[#dbbc8224] px-3.5 py-3 flex items-center justify-between">
            <span className="text-[#b0b2b9]">Email verified</span>
            {user?.emailVerified ? (
              <span className="text-[#9fc59b] inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> Yes
              </span>
            ) : (
              <Link to="/account/profile" className="text-[#efd18e] hover:underline">
                Verify
              </Link>
            )}
          </div>
          <div className="border border-[#dbbc8224] px-3.5 py-3 flex items-center justify-between">
            <span className="text-[#b0b2b9]">Phone verified</span>
            {user?.phoneVerified ? (
              <span className="text-[#9fc59b] inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> Yes
              </span>
            ) : (
              <span className="text-[#88837a]">Pending OTP</span>
            )}
          </div>
          <div className="border border-[#dbbc8224] px-3.5 py-3 flex items-center justify-between">
            <span className="text-[#b0b2b9]">Birth profile</span>
            {birthProfile ? (
              <span className="text-[#9fc59b] inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            ) : (
              <Link to="/account/profile" className="text-[#efd18e] hover:underline">
                Add
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
