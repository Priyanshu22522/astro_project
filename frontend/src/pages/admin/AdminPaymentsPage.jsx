import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminPaymentsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'payments', { page, status, q }],
    queryFn: () =>
      adminApi.listAdminPayments({
        page,
        limit: 25,
        ...(status ? { status } : {}),
        ...(q.trim() ? { q: q.trim() } : {}),
      }),
  });

  const payments = data?.payments || [];
  const meta = data?.meta || { page: 1, total: 0, totalPages: 1 };

  const statusTone = (st) => {
    if (st === 'captured') return 'success';
    if (st === 'created') return 'gold';
    if (st === 'refunded') return 'neutral';
    return 'error';
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Razorpay Verified Ledger
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
            Payments ({meta.total})
          </h1>
        </div>
        <div className="text-[11px] text-[#9fc59b] flex items-center gap-1.5 border border-[#9fc59b44] bg-[#9fc59b12] px-3 py-1.5">
          <ShieldCheck className="h-3.5 w-3.5" /> Read-only reconciliation (verified by signature & webhook)
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search order ID, payment ID, or customer…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="input-celestial pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="input-celestial max-w-[180px]"
          aria-label="Filter payment status"
        >
          <option value="">All statuses</option>
          <option value="created">Created / Pending</option>
          <option value="captured">Successful</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      {isLoading ? (
        <Spinner label="Loading payment transactions…" />
      ) : (
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#dbbc8224] bg-[#111318] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Razorpay IDs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc8218]">
              {payments.map((p) => (
                <tr key={`${p.source}-${p.id}`} className="hover:bg-[#ffffff04]">
                  <td className="px-4 py-3 text-[#88837a] whitespace-nowrap">{formatDateTimeIST(p.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="text-[#f0ece4]">{p.customer_name || '—'}</div>
                    <div className="text-[#88837a]">{p.customer_email || p.customer_phone || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-[#b0b2b9]">{p.description}</td>
                  <td className="px-4 py-3 font-medium text-[#efd18e] whitespace-nowrap">
                    {formatInr(p.amount_paise / 100)}
                  </td>
                  <td className="px-4 py-3 uppercase text-[#b0b2b9]">{p.payment_method || 'razorpay'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={statusTone(p.status)}>
                      {p.status === 'captured' ? 'successful' : p.status}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-[#88837a]">
                    <div>Ord: {p.provider_order_id}</div>
                    <div>Pay: {p.provider_payment_id || '—'}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#b0b2b9]">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn-outline-gold px-4 py-2 disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="btn-outline-gold px-4 py-2 disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
