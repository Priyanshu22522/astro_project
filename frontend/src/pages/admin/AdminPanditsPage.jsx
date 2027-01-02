import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileQuestion, Search, ShieldOff, X } from 'lucide-react';
import toast from 'react-hot-toast';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

const TABS = [
  { id: '', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'suspended', label: 'Suspended' },
];

export default function AdminPanditsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'pandits', { status, q, page }],
    queryFn: () =>
      adminApi.listAdminPandits({
        page,
        limit: 20,
        ...(status ? { status } : {}),
        ...(q.trim() ? { q: q.trim() } : {}),
      }),
  });

  const verifyMutation = useMutation({
    mutationFn: ({ id, body }) => adminApi.verifyAdminPandit(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'pandits'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      toast.success('Pandit verification updated & notification sent.');
    },
    onError: (err) => toast.error(err.message || 'Could not update verification status.'),
  });

  const handleReject = (p) => {
    const reason = window.prompt(`Enter rejection reason for ${p.name}:`);
    if (!reason || !reason.trim()) return;
    verifyMutation.mutate({
      id: p.user_id,
      body: { verificationStatus: 'rejected', rejectionReason: reason.trim() },
    });
  };

  const handleRequestDocs = (p) => {
    const note = window.prompt(`What additional documents are needed from ${p.name}?`);
    if (!note || !note.trim()) return;
    verifyMutation.mutate({
      id: p.user_id,
      body: { verificationStatus: 'pending', docsRequested: true, docsRequestNote: note.trim() },
    });
  };

  const handleSuspend = (p) => {
    const note = window.prompt(`Reason for suspending ${p.name}?`) || '';
    verifyMutation.mutate({
      id: p.user_id,
      body: { verificationStatus: 'suspended', adminNotes: note.trim() || undefined },
    });
  };

  const pandits = data?.pandits || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Verification Workflow
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
          Pandit Verification ({data?.meta?.total ?? 0})
        </h1>
        <p className="text-xs text-[#88837a] mt-1">
          Only Approved Pandits appear in the public astrologer listing and can receive consultation requests.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 border border-[#dbbc8230] bg-[#151821] p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setStatus(t.id); setPage(1); }}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] cursor-pointer ${
                status === t.id ? 'bg-[#d3ac69] text-[#15120d] font-medium' : 'text-[#b0b2b9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[240px]">
          <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search Pandit name/email…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="input-celestial pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <Spinner label="Loading Pandit applications…" />
      ) : pandits.length === 0 ? (
        <div className="border border-[#dbbc8224] bg-[#151821] p-10 text-center text-sm text-[#88837a]">
          No Pandit applications match this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {pandits.map((p) => {
            const vStatus = p.verification_status || 'pending';
            const docs = Array.isArray(p.verification_documents) ? p.verification_documents : [];
            return (
              <div key={p.user_id} className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {p.profile_picture ? (
                      <img
                        src={p.profile_picture}
                        alt={p.name}
                        className="h-14 w-14 rounded-full object-cover border border-[#d3ac6955]"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-full border border-[#d3ac6955] bg-[#d3ac6918] flex items-center justify-center font-serif-display text-2xl text-[#efd18e]">
                        {(p.name || 'P')[0]}
                      </div>
                    )}
                    <div className="space-y-1">
                      <h2 className="font-serif-display text-2xl text-[#f0ece4]">{p.name}</h2>
                      <p className="text-xs text-[#b0b2b9]">
                        {p.email} · {p.phone || 'No phone'} · Applied {formatDateTimeIST(p.joined_at)}
                      </p>
                      <p className="text-xs text-[#d3ac69]">
                        {p.experience_years} yrs exp · Fee: {formatInr(Number(p.consultation_fee_paise || 0) / 100)} ·{' '}
                        {p.total_consultations} consultations
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    tone={
                      vStatus === 'approved' ? 'success' : vStatus === 'pending' ? 'gold' : 'error'
                    }
                  >
                    {vStatus}
                  </StatusBadge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs border-t border-[#dbbc8220] pt-3">
                  <div>
                    <p className="text-[#88837a] uppercase text-[10px]">Expertise</p>
                    <p className="text-[#f0ece4] mt-0.5">{(p.areas_of_expertise || []).join(', ') || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[#88837a] uppercase text-[10px]">Languages</p>
                    <p className="text-[#f0ece4] mt-0.5">{(p.languages_known || []).join(', ') || '—'}</p>
                  </div>
                  {p.qualifications && (
                    <div className="md:col-span-2">
                      <p className="text-[#88837a] uppercase text-[10px]">Qualifications</p>
                      <p className="text-[#f0ece4] mt-0.5">{p.qualifications}</p>
                    </div>
                  )}
                  <div className="md:col-span-2">
                    <p className="text-[#88837a] uppercase text-[10px]">Bio</p>
                    <p className="text-[#b0b2b9] mt-0.5">{p.bio || '—'}</p>
                  </div>
                  {docs.length > 0 && (
                    <div className="md:col-span-2">
                      <p className="text-[#88837a] uppercase text-[10px] mb-1">Verification Documents</p>
                      <div className="flex flex-wrap gap-2">
                        {docs.map((d, idx) => (
                          <a
                            key={`${d.url}-${idx}`}
                            href={d.url}
                            target="_blank"
                            rel="noreferrer"
                            className="border border-[#d3ac6955] px-2.5 py-1 text-[#efd18e] hover:bg-[#d3ac6918]"
                          >
                            {d.label || `Document ${idx + 1}`}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {p.rejection_reason && (
                  <p className="text-xs text-[#efa2a0] bg-[#d97c7614] border border-[#d97c7644] px-3 py-2">
                    Rejection reason: {p.rejection_reason}
                  </p>
                )}
                {p.docs_requested && p.docs_request_note && (
                  <p className="text-xs text-[#efd18e] bg-[#d3ac6914] border border-[#d3ac6944] px-3 py-2">
                    Docs requested: {p.docs_request_note}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#dbbc8220]">
                  {vStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          id: p.user_id,
                          body: { verificationStatus: 'approved' },
                        })
                      }
                      className="btn-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </button>
                  )}
                  {vStatus === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={verifyMutation.isPending}
                        onClick={() => handleRequestDocs(p)}
                        className="btn-outline-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileQuestion className="h-3.5 w-3.5" /> Request Docs
                      </button>
                      <button
                        type="button"
                        disabled={verifyMutation.isPending}
                        onClick={() => handleReject(p)}
                        className="border border-[#d97c7666] text-[#efa2a0] hover:bg-[#d97c7618] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {vStatus === 'approved' && (
                    <button
                      type="button"
                      disabled={verifyMutation.isPending}
                      onClick={() => handleSuspend(p)}
                      className="border border-[#d97c7666] text-[#efa2a0] hover:bg-[#d97c7618] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldOff className="h-3.5 w-3.5" /> Suspend
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
