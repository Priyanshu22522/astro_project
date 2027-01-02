import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, Copy, Gift, Loader2, Share2, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import * as usersApi from '../../api/users';
import * as walletApi from '../../api/wallet';
import { useLanguage } from '../../context/LanguageContext';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function ReferralsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [redeeming, setRedeeming] = useState(null);

  const dashQuery = useQuery({
    queryKey: ['me', 'dashboard'],
    queryFn: usersApi.getDashboard,
  });

  const walletQuery = useQuery({
    queryKey: ['wallet', 'tokens'],
    queryFn: walletApi.getTokenWallet,
  });

  const refQuery = useQuery({
    queryKey: ['referrals', 'me'],
    queryFn: walletApi.getReferralDetails,
  });

  if (dashQuery.isLoading || walletQuery.isLoading) {
    return <Spinner label={t('common.loading')} />;
  }

  const code = dashQuery.data?.summary?.referralCode || refQuery.data?.referralCode || '';
  const referralCount = dashQuery.data?.summary?.referralCount ?? 0;
  const shareUrl = `${window.location.origin}/register?ref=${code}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join Nakshatra Aura using my referral link and get 10% off your first eligible order: ${shareUrl}`
  )}`;

  const wallet = walletQuery.data || {};
  const tokenBalance = Number(wallet.tokenBalance || 0);
  const coinBalance = Number(wallet.coinBalance || 0);
  const transactions = wallet.transactions || [];
  const rewards = refQuery.data?.rewards || [];

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.error('Copy failed. Please copy manually.');
    }
  };

  const handleRedeem = async (target) => {
    setRedeeming(target);
    try {
      await walletApi.redeemTokens(target);
      toast.success('Tokens redeemed successfully!');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wallet', 'tokens'] }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] }),
      ]);
    } catch (err) {
      toast.error(err.message || 'Could not redeem tokens.');
    } finally {
      setRedeeming(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Good things travel
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          {t('wallet.title')} & <em className="italic text-[#efd18e]">Referrals.</em>
        </h1>
      </div>

      {/* Virtual Token & Coin Wallet (100 Tokens = 1 Coin) */}
      <div className="border border-[#efd18e66] bg-[#16181f] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#efd18e] flex items-center gap-1.5">
              <Coins className="h-3.5 w-3.5" /> {t('wallet.rule')}
            </p>
            <div className="flex flex-wrap items-baseline gap-6 pt-1">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#88837a]">
                  {t('wallet.tokens')}
                </p>
                <p className="font-serif-display text-4xl text-[#efd18e]">
                  {tokenBalance.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#88837a]">
                  {t('wallet.coins')}
                </p>
                <p className="font-serif-display text-4xl text-[#f0ece4]">
                  {coinBalance.toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs text-[#b0b2b9]">
            <StatusBadge tone="gold">
              <Sparkles className="h-3 w-3" /> {wallet.paidQuestionCredits ?? 0} Question Credits
            </StatusBadge>
            <StatusBadge tone="neutral">
              {wallet.paidKundliCredits ?? 0} Kundli Credits
            </StatusBadge>
          </div>
        </div>

        <p className="text-xs text-[#88837a] border-t border-[#dbbc8224] pt-3">
          {t('wallet.note')}
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={tokenBalance < 100 || redeeming === 'question_credit'}
            onClick={() => handleRedeem('question_credit')}
            className="btn-gold px-4 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {redeeming === 'question_credit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {t('wallet.redeemQ')}
          </button>
          <button
            type="button"
            disabled={tokenBalance < 200 || redeeming === 'kundli_credit'}
            onClick={() => handleRedeem('kundli_credit')}
            className="btn-outline-gold px-4 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {redeeming === 'kundli_credit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {t('wallet.redeemK')}
          </button>
        </div>

        {/* Token Transaction History */}
        <div className="border-t border-[#dbbc8224] pt-4 space-y-2">
          <h2 className="text-xs uppercase tracking-[0.14em] text-[#d3ac69]">
            {t('wallet.txHistory')}
          </h2>
          {transactions.length === 0 ? (
            <p className="text-xs text-[#88837a]">{t('wallet.noTx')}</p>
          ) : (
            <div className="divide-y divide-[#dbbc8220] text-xs">
              {transactions.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[#f0ece4]">{tx.reason}</p>
                    <p className="text-[#88837a]">{formatDateTimeIST(tx.createdAt)}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={
                        tx.type === 'credit' ? 'text-[#9fc59b] font-medium' : 'text-[#efa2a0] font-medium'
                      }
                    >
                      {tx.type === 'credit' ? '+' : '−'}
                      {tx.tokens} Tokens ({tx.coins} Coins)
                    </span>
                    <p className="text-[#88837a]">
                      {tx.type === 'credit' ? t('wallet.credit') : t('wallet.debit')} · Bal:{' '}
                      {tx.balanceAfter}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Referral Sharing Card */}
      <div className="border border-[#dbbc824a] bg-[#16181f] p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">
              Your unique referral code
            </p>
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

        {rewards.length > 0 && (
          <div className="border-t border-[#dbbc8224] pt-4 space-y-2 text-xs">
            <h3 className="uppercase tracking-[0.14em] text-[#d3ac69]">Referral Rewards</h3>
            {rewards.map((r) => (
              <div key={r.id} className="flex justify-between py-2 border-b border-[#dbbc8220] last:border-b-0">
                <span>
                  {formatInr(r.amountPaise / 100)} ({r.percent}%)
                </span>
                <span className="text-[#88837a]">
                  {r.status} · {formatDateTimeIST(r.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
