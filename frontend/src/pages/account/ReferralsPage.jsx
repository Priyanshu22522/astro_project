import { useQuery } from '@tanstack/react-query';
import { Copy, Gift, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import * as usersApi from '../../api/users';
import { BackendPendingNotice, Spinner } from '../../components/ui/Primitives';

export default function ReferralsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['me', 'dashboard'],
    queryFn: usersApi.getDashboard,
  });

  if (isLoading) return <Spinner label="Loading referrals…" />;

  const code = data?.summary?.referralCode || '';
  const referralCount = data?.summary?.referralCount ?? 0;
  const shareUrl = `${window.location.origin}/register?ref=${code}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join Nakshatra Aura using my referral link and get 10% off your first eligible order: ${shareUrl}`
  )}`;

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.error('Copy failed. Please copy manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Good things travel
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Referrals & <em className="italic text-[#efd18e]">Wallet.</em>
        </h1>
      </div>

      <div className="border border-[#dbbc824a] bg-[#16181f] p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">Your unique code (Live from Neon DB)</p>
            <p className="font-serif-display text-4xl tracking-[0.12em] text-[#efd18e]">{code}</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#88837a]">Friends joined</p>
            <p className="font-serif-display text-4xl text-[#f0ece4]">{referralCount}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => copy(code, 'Referral code')}
            className="btn-gold px-5 py-3 inline-flex items-center gap-2 cursor-pointer"
          >
            <Copy className="h-4 w-4" /> Copy code
          </button>
          <button
            type="button"
            onClick={() => copy(shareUrl, 'Referral link')}
            className="btn-outline-gold px-5 py-3 inline-flex items-center gap-2 cursor-pointer"
          >
            <Gift className="h-4 w-4" /> Copy link
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline-gold px-5 py-3 inline-flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" /> Share on WhatsApp
          </a>
        </div>

        <p className="text-xs text-[#88837a] break-all">
          Invite URL: <span className="text-[#b0b2b9]">{shareUrl}</span>
        </p>
      </div>

      <BackendPendingNotice
        phase="Phase 7 · Referral Rewards & Wallet API"
        title="Wallet credits & reward history pending"
        details="Your referral code and signups are already tracked in PostgreSQL (`users.referral_code` & `users.referred_by`). Automatic 10%/5% wallet rewards and redemptions activate in Phase 7."
      />
    </div>
  );
}
