import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import * as adminApi from '../../api/admin';
import { useAuth } from '../../context/AuthContext';
import { formatDateTimeIST } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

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

  const updateUserMutation = useMutation({
    mutationFn: ({ id, body }) => adminApi.updateAdminUser(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success('User updated (audit log recorded).');
    },
    onError: (err) => toast.error(err.message || 'Could not update user.'),
  });

  const users = data?.users || [];
  const meta = data?.meta || { page: 1, total: 0, totalPages: 1 };
  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Live Admin API
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Users ({meta.total})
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
          <option value="blocked">Blocked</option>
          <option value="deleted">Deleted</option>
        </select>
      </div>

      {isLoading ? (
        <Spinner label="Loading users from Neon…" />
      ) : isError ? (
        <div className="border border-[#d97c7655] bg-[#d97c7614] p-5 text-sm text-[#efa2a0]">
          {error?.message || 'Failed to load users.'}
        </div>
      ) : (
        <div className="border border-[#dbbc8236] bg-[#16181f] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#dbbc822b] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9] bg-[#13151b]">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Referral</th>
                <th className="px-4 py-3">Joined</th>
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
                        onChange={(e) =>
                          updateUserMutation.mutate({ id: u.id, body: { status: e.target.value } })
                        }
                        className="bg-[#111318] border border-[#dbbc8236] text-xs px-2 py-1 text-[#f0ece4]"
                      >
                        <option value="active">active</option>
                        <option value="blocked">blocked</option>
                        <option value="deleted">deleted</option>
                      </select>
                    ) : (
                      <StatusBadge tone={u.status === 'active' ? 'success' : 'error'}>
                        {u.status}
                      </StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-[#efd18e]">{u.referralCode}</td>
                  <td className="px-4 py-3 text-xs text-[#88837a]">{formatDateTimeIST(u.createdAt)}</td>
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
          <span>
            Page {meta.page} of {meta.totalPages}
          </span>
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
