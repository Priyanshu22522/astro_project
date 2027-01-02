import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminConsultationsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [dispute, setDispute] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'consultations', { status, dispute }],
    queryFn: () =>
      adminApi.listAdminConsultations({
        limit: 50,
        ...(status ? { status } : {}),
        ...(dispute ? { dispute } : {}),
      }),
  });

  const disputeMutation = useMutation({
    mutationFn: ({ id, body }) => adminApi.updateConsultationDispute(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'consultations'] });
      toast.success('Dispute status updated.');
    },
    onError: (err) => toast.error(err.message || 'Could not update dispute.'),
  });

  const handleDispute = (c, nextStatus) => {
    const notes = window.prompt(`Investigation notes for "${c.topic}":`, c.dispute_notes || '') || '';
    disputeMutation.mutate({
      id: c.id,
      body: { disputeStatus: nextStatus, disputeNotes: notes.trim() || undefined },
    });
  };

  const rows = data?.consultations || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Platform Operations
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
          Consultations ({data?.meta?.total ?? rows.length})
        </h1>
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="input-celestial max-w-[180px]"
          aria-label="Filter consultation status"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={dispute}
          onChange={(e) => setDispute(e.target.value)}
          className="input-celestial max-w-[180px]"
          aria-label="Filter dispute status"
        >
          <option value="">All disputes</option>
          <option value="open">Open disputes</option>
          <option value="investigating">Investigating</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {isLoading ? (
        <Spinner label="Loading consultations…" />
      ) : rows.length === 0 ? (
        <div className="border border-[#dbbc8224] bg-[#151821] p-10 text-center text-sm text-[#88837a]">
          No consultations found.
        </div>
      ) : (
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#dbbc8224] bg-[#111318] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Pandit</th>
                <th className="px-4 py-3">Fee</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Dispute</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc8218]">
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 text-[#88837a] whitespace-nowrap">{formatDateTimeIST(c.created_at)}</td>
                  <td className="px-4 py-3 text-[#f0ece4]">{c.topic}</td>
                  <td className="px-4 py-3 text-[#b0b2b9]">{c.customer_name || c.customer_email}</td>
                  <td className="px-4 py-3 text-[#efd18e]">{c.pandit_name || c.pandit_email}</td>
                  <td className="px-4 py-3 text-[#f0ece4]">{formatInr(Number(c.fee_paise || 0) / 100)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      tone={c.status === 'completed' ? 'success' : c.status === 'rejected' ? 'error' : 'gold'}
                    >
                      {c.status}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={c.dispute_status || 'none'}
                      onChange={(e) => handleDispute(c, e.target.value)}
                      className="bg-[#111318] border border-[#dbbc8236] px-2 py-1 text-[11px] text-[#f0ece4]"
                    >
                      <option value="none">none</option>
                      <option value="open">open</option>
                      <option value="investigating">investigating</option>
                      <option value="resolved">resolved</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
