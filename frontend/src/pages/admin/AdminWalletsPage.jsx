import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, Loader2, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST } from '../../utils/format';
import { Spinner } from '../../components/ui/Primitives';

export default function AdminWalletsPage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjType, setAdjType] = useState('credit');
  const [adjTokens, setAdjTokens] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'wallets', { q, page }],
    queryFn: () =>
      adminApi.listAdminWallets({ page, limit: 20, ...(q.trim() ? { q: q.trim() } : {}) }),
  });

  const adjustMutation = useMutation({
    mutationFn: ({ userId, body }) => adminApi.adjustAdminWallet(userId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallets'] });
      toast.success('Wallet adjusted & audit log recorded.');
      setAdjustTarget(null);
      setAdjTokens('');
      setAdjReason('');
    },
    onError: (err) => toast.error(err.message || 'Could not adjust wallet.'),
  });

  const handleAdjust = (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    adjustMutation.mutate({
      userId: adjustTarget.id,
      body: { type: adjType, tokens: Number(adjTokens), reason: adjReason.trim() },
    });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Virtual Currency Control
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
          Wallet Management
        </h1>
        <p className="text-xs text-[#88837a] mt-1">
          Conversion rule: 100 Tokens = 1 Coin. Tokens are stored as the single base currency; all adjustments require a reason and are audited.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search customer…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          className="input-celestial pl-9"
        />
      </div>

      {isLoading ? (
        <Spinner label="Loading wallets…" />
      ) : (
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#dbbc8224] bg-[#111318] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Tokens</th>
                <th className="px-4 py-3">Coins (÷100)</th>
                <th className="px-4 py-3">Credits</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc8218]">
              {(data?.wallets || []).map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-3">
                    <div className="text-[#f0ece4]">{w.name || '—'}</div>
                    <div className="text-[#88837a]">{w.email || w.phone}</div>
                  </td>
                  <td className="px-4 py-3 text-[#efd18e] font-medium">
                    {w.tokenBalance.toLocaleString()} Tokens
                  </td>
                  <td className="px-4 py-3 text-[#f0ece4]">{w.coinBalance.toFixed(2)} Coins</td>
                  <td className="px-4 py-3 text-[#b0b2b9]">
                    {w.paidQuestionCredits} Q · {w.paidKundliCredits} K
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setAdjustTarget(w)}
                      className="btn-outline-gold px-3 py-1.5 text-[10px] cursor-pointer"
                    >
                      Adjust
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Recent Wallet Transactions */}
      <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-3">
        <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
          <Coins className="h-5 w-5 text-[#d3ac69]" /> Recent Token Transactions
        </h2>
        <div className="divide-y divide-[#dbbc8218] text-xs">
          {(data?.recentTransactions || []).map((tx) => (
            <div key={tx.id} className="py-2.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-[#f0ece4]">{tx.user_name || tx.user_email} — {tx.reason}</p>
                <p className="text-[#88837a]">{formatDateTimeIST(tx.created_at)}</p>
              </div>
              <div className="text-right shrink-0">
                <span className={tx.type === 'credit' ? 'text-[#9fc59b]' : 'text-[#efa2a0]'}>
                  {tx.type === 'credit' ? '+' : '−'}{tx.tokens} Tokens
                </span>
                <p className="text-[#88837a]">Bal: {tx.balance_after}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Adjust Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setAdjustTarget(null); }}
        >
          <div className="w-full max-w-md border border-[#dbbc8252] bg-[#151821] p-6 space-y-4 relative">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="absolute top-4 right-4 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="font-serif-display text-2xl text-[#f0ece4]">Adjust Wallet</h2>
            <p className="text-xs text-[#88837a]">
              {adjustTarget.name || adjustTarget.email} · Current: {adjustTarget.tokenBalance} Tokens ({adjustTarget.coinBalance} Coins)
            </p>
            <form onSubmit={handleAdjust} className="space-y-3">
              <div className="flex gap-2">
                {['credit', 'debit'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAdjType(t)}
                    className={`flex-1 py-2 text-xs uppercase tracking-[0.12em] border cursor-pointer ${
                      adjType === t
                        ? 'border-[#efd18e] bg-[#d3ac6922] text-[#efd18e]'
                        : 'border-[#dbbc822b] text-[#b0b2b9]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="1"
                required
                placeholder="Token amount (100 Tokens = 1 Coin)"
                className="input-celestial"
                value={adjTokens}
                onChange={(e) => setAdjTokens(e.target.value)}
              />
              <textarea
                rows={3}
                minLength={5}
                required
                placeholder="Mandatory reason for adjustment (min 5 chars)"
                className="input-celestial resize-none"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
              />
              <button
                type="submit"
                disabled={adjustMutation.isPending}
                className="btn-gold w-full py-3 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {adjustMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm {adjType} & Record Audit Log
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
