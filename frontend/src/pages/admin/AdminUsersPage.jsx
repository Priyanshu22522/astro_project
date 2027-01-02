import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import * as adminApi from '../../api/admin';
import { useAuth } from '../../context/AuthContext';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin', 'users', { page, q, role: roleFilter, status: statusFilter }],
    queryFn: () =>
      adminApi.listAdminUsers({
        page,
        limit: 20,
        ...(q.trim() ? { q: q.trim() } : {}),
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'user-detail', selectedUserId],
    queryFn: () => adminApi.getAdminUserDetail(selectedUserId),
    enabled: Boolean(selectedUserId),
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ id, body }) => adminApi.updateAdminUser(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      if (selectedUserId) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'user-detail', selectedUserId] });
      }
      toast.success('User updated (audit log recorded).');
    },
    onError: (err) => toast.error(err.message || 'Could not update user.'),
  });

  const handleStatusChange = (u, nextStatus) => {
    let reason = '';
    if (nextStatus === 'blocked') {
      reason = window.prompt(`Reason for suspending ${u.name || u.email}?`) || '';
      if (!reason.trim()) return;
    }
    updateUserMutation.mutate({
      id: u.id,
      body: { status: nextStatus, ...(reason.trim() ? { reason: reason.trim() } : {}) },
    });
  };

  const users = data?.users || [];
  const meta = data?.meta || { page: 1, total: 0, totalPages: 1 };
  const isAdmin = currentUser?.role === 'admin';
  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Customer Management
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
          Users & Customers ({meta.total})
        </h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name, email, or phone…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="input-celestial pl-9"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          className="input-celestial max-w-[160px]"
          aria-label="Filter by role"
        >
          <option value="">All roles</option>
          <option value="customer">Customer</option>
          <option value="pandit">Pandit</option>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="input-celestial max-w-[160px]"
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="blocked">Suspended</option>
          <option value="deleted">Deleted</option>
        </select>
      </div>

      {isLoading ? (
        <Spinner label="Loading users…" />
      ) : isError ? (
        <div className="border border-[#d97c7655] bg-[#d97c7614] p-5 text-sm text-[#efa2a0]">
          {error?.message || 'Failed to load users.'}
        </div>
      ) : (
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#dbbc822b] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9] bg-[#111318]">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc821a]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#ffffff04]">
                  <td className="px-4 py-3 font-medium text-[#f0ece4]">{u.name || '—'}</td>
                  <td className="px-4 py-3 text-xs text-[#b0b2b9]">
                    <div>{u.email || '—'}</div>
                    <div>{u.phone || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <select
                        value={u.role}
                        disabled={updateUserMutation.isPending}
                        onChange={(e) =>
                          updateUserMutation.mutate({ id: u.id, body: { role: e.target.value } })
                        }
                        className="bg-[#111318] border border-[#dbbc8236] text-xs px-2 py-1 text-[#efd18e]"
                      >
                        <option value="customer">customer</option>
                        <option value="pandit">pandit</option>
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <StatusBadge tone="gold">{u.role}</StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin && u.id !== currentUser?.id ? (
                      <select
                        value={u.status}
                        disabled={updateUserMutation.isPending}
                        onChange={(e) => handleStatusChange(u, e.target.value)}
                        className="bg-[#111318] border border-[#dbbc8236] text-xs px-2 py-1 text-[#f0ece4]"
                      >
                        <option value="active">active</option>
                        <option value="blocked">suspended</option>
                        <option value="deleted">deleted</option>
                      </select>
                    ) : (
                      <StatusBadge tone={u.status === 'active' ? 'success' : 'error'}>
                        {u.status}
                      </StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#88837a] whitespace-nowrap">
                    {formatDateTimeIST(u.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(u.id)}
                      className="btn-outline-gold px-3 py-1.5 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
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

      {/* Customer Detail Drawer */}
      {selectedUserId && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedUserId(null); }}
        >
          <div className="w-full max-w-xl bg-[#13151b] border-l border-[#dbbc8244] h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between border-b border-[#dbbc8224] pb-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69]">Customer Profile</p>
                <h2 className="font-serif-display text-3xl text-[#f0ece4] mt-0.5">
                  {detail?.user?.name || 'Loading…'}
                </h2>
                <p className="text-xs text-[#88837a]">
                  {detail?.user?.email} · {detail?.user?.phone || 'No phone'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="p-2 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                aria-label="Close profile drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailQuery.isLoading ? (
              <Spinner label="Loading customer details…" />
            ) : detail ? (
              <div className="space-y-5 text-xs">
                {detail.user.suspensionReason && (
                  <div className="border border-[#d97c7655] bg-[#d97c7614] p-3 text-[#efa2a0]">
                    Suspended: {detail.user.suspensionReason}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="border border-[#dbbc8224] bg-[#191c24] p-3">
                    <p className="text-[#88837a] uppercase text-[9px]">Tokens / Coins</p>
                    <p className="text-[#efd18e] font-medium text-base mt-0.5">
                      {detail.user.tokenBalance} ({detail.user.coinBalance})
                    </p>
                  </div>
                  <div className="border border-[#dbbc8224] bg-[#191c24] p-3">
                    <p className="text-[#88837a] uppercase text-[9px]">Questions Asked</p>
                    <p className="text-[#f0ece4] font-medium text-base mt-0.5">
                      {detail.questionUsage?.total_questions ?? 0}
                    </p>
                  </div>
                  <div className="border border-[#dbbc8224] bg-[#191c24] p-3">
                    <p className="text-[#88837a] uppercase text-[9px]">Paid Credits</p>
                    <p className="text-[#9fc59b] font-medium text-base mt-0.5">
                      {detail.user.paidQuestionCredits} Q · {detail.user.paidKundliCredits} K
                    </p>
                  </div>
                </div>

                <section className="space-y-2">
                  <h3 className="uppercase tracking-[0.14em] text-[#d3ac69]">Subscriptions ({detail.subscriptions.length})</h3>
                  {detail.subscriptions.length === 0 ? (
                    <p className="text-[#88837a]">No subscriptions.</p>
                  ) : (
                    detail.subscriptions.map((s) => (
                      <div key={s.id} className="border border-[#dbbc8220] p-2.5 flex justify-between">
                        <span>{s.plan_name}</span>
                        <span className="text-[#88837a]">{s.status} · ends {formatDateTimeIST(s.ends_at)}</span>
                      </div>
                    ))
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="uppercase tracking-[0.14em] text-[#d3ac69]">Kundli History ({detail.kundlis.length})</h3>
                  {detail.kundlis.length === 0 ? (
                    <p className="text-[#88837a]">No Kundlis generated.</p>
                  ) : (
                    detail.kundlis.map((k) => (
                      <div key={k.id} className="border border-[#dbbc8220] p-2.5 flex justify-between gap-2">
                        <span>{k.person_name} · {k.rashi || '—'}</span>
                        <span className="text-[#88837a]">{k.place}</span>
                      </div>
                    ))
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="uppercase tracking-[0.14em] text-[#d3ac69]">Credit & Order Payments</h3>
                  {detail.creditPurchases.length === 0 && detail.orders.length === 0 ? (
                    <p className="text-[#88837a]">No payments recorded.</p>
                  ) : (
                    <>
                      {detail.creditPurchases.map((cp) => (
                        <div key={cp.id} className="border border-[#dbbc8220] p-2.5 flex justify-between">
                          <span>{cp.quantity} {cp.kind} credit(s) · {cp.status}</span>
                          <span className="text-[#efd18e]">{formatInr(cp.amount_paise / 100)}</span>
                        </div>
                      ))}
                      {detail.orders.map((o) => (
                        <div key={o.id} className="border border-[#dbbc8220] p-2.5 flex justify-between">
                          <span>Order · {o.status}</span>
                          <span className="text-[#efd18e]">{formatInr(o.total_paise / 100)}</span>
                        </div>
                      ))}
                    </>
                  )}
                </section>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
