import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminActivityLogsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'audit-logs', { page, action }],
    queryFn: () =>
      adminApi.listAdminAuditLogs({
        page,
        limit: 25,
        ...(action.trim() ? { action: action.trim() } : {}),
      }),
  });

  const logs = data?.logs || [];
  const meta = data?.meta || { page: 1, total: 0, totalPages: 1 };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Audit Trail
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
          Admin Activity Logs ({meta.total})
        </h1>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Filter by action (e.g. pandit, wallet)…"
          className="input-celestial pl-9"
          value={action}
          onChange={(e) => { setAction(e.target.value); setPage(1); }}
        />
      </div>

      {isLoading ? (
        <Spinner label="Loading activity logs…" />
      ) : (
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#dbbc8224] bg-[#111318] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc8218]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#ffffff04]">
                  <td className="px-4 py-3 text-[#88837a] whitespace-nowrap">{formatDateTimeIST(l.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="text-[#f0ece4]">{l.actor_name || 'System'}</div>
                    <div className="text-[#88837a]">{l.actor_email || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone="gold">{l.action}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-[#b0b2b9]">
                    {l.entity} {l.entity_id ? `· ${String(l.entity_id).slice(0, 8)}…` : ''}
                  </td>
                  <td className="px-4 py-3 text-[#88837a] max-w-xs truncate font-mono">
                    {l.diff ? JSON.stringify(l.diff) : '—'}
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
