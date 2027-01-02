import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Star, Wallet, X } from 'lucide-react';
import toast from 'react-hot-toast';
import * as panditApi from '../../api/pandit';
import { useLanguage } from '../../context/LanguageContext';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { EmptyState, Spinner, StatusBadge } from '../../components/ui/Primitives';

export function PanditOverviewPage() {
  const { t } = useLanguage();
  const { data, isLoading } = useQuery({
    queryKey: ['pandit', 'dashboard'],
    queryFn: panditApi.getPanditDashboard,
  });

  if (isLoading) return <Spinner label={t('common.loading')} />;
  const stats = data?.stats || {};
  const profile = data?.profile || {};
  const vStatus = profile.verificationStatus || (profile.isVerified ? 'approved' : 'pending');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> {t('pandit.portal')}
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1">{t('pandit.dashboard')}</h1>
        </div>
        <StatusBadge
          tone={vStatus === 'approved' ? 'success' : vStatus === 'pending' ? 'gold' : 'error'}
        >
          Verification: {vStatus}
        </StatusBadge>
      </div>

      {vStatus === 'pending' && (
        <div className="border border-[#efd18e55] bg-[#d3ac6914] p-4 text-xs text-[#efd18e] leading-relaxed">
          Your Pandit application is currently <strong>pending review</strong>. You will appear in the public astrologer listing and receive consultation requests once approved by an administrator.
          {profile.docsRequested && profile.docsRequestNote && (
            <p className="mt-2 text-[#f0ece4]">
              <strong>Additional documents requested:</strong> {profile.docsRequestNote}
            </p>
          )}
        </div>
      )}

      {vStatus === 'rejected' && (
        <div className="border border-[#d97c7655] bg-[#d97c7614] p-4 text-xs text-[#efa2a0] leading-relaxed">
          Your application was <strong>rejected</strong>.
          {profile.rejectionReason ? ` Reason: ${profile.rejectionReason}` : ''}
        </div>
      )}

      {vStatus === 'suspended' && (
        <div className="border border-[#d97c7655] bg-[#d97c7614] p-4 text-xs text-[#efa2a0] leading-relaxed">
          Your profile is currently <strong>suspended</strong> and hidden from the public astrologer directory.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: t('pandit.totalConsults'), value: stats.totalConsultations ?? 0 },
          { label: t('pandit.pendingReq'), value: stats.pendingConsultations ?? 0 },
          { label: t('pandit.completed'), value: stats.completedConsultations ?? 0 },
          { label: t('pandit.totalEarnings'), value: formatInr((stats.totalEarningsPaise ?? 0) / 100) },
          { label: 'Available Balance', value: formatInr((stats.availableBalancePaise ?? 0) / 100) },
          {
            label: t('pandit.avgRating'),
            value: (
              <span className="inline-flex items-center gap-1.5">
                <Star className="h-5 w-5 text-[#efd18e]" />
                {Number(stats.ratingAvg || 0).toFixed(1)} ({stats.ratingCount || 0})
              </span>
            ),
          },
        ].map((card) => (
          <div key={card.label} className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-1.5">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#b0b2b9]">{card.label}</p>
            <div className="font-serif-display text-3xl text-[#efd18e]">{card.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PanditConsultationsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['pandit', 'consultations'],
    queryFn: panditApi.listPanditConsultations,
  });

  const handleStatus = async (id, status) => {
    setBusyId(id);
    try {
      await panditApi.updateConsultationStatus(id, { status });
      toast.success(`Consultation marked ${status}.`);
      queryClient.invalidateQueries({ queryKey: ['pandit'] });
    } catch (err) {
      toast.error(err.message || 'Could not update consultation.');
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) return <Spinner label={t('common.loading')} />;
  const consultations = data?.consultations || [];

  return (
    <div className="space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">{t('pandit.consultations')}</h1>
      {consultations.length === 0 ? (
        <EmptyState
          title="No consultation requests yet"
          description="Incoming requests from seekers will appear here with their chart details."
        />
      ) : (
        <div className="space-y-4">
          {consultations.map((c) => (
            <div key={c.id} className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-2xl text-[#f0ece4]">{c.topic}</h2>
                  <p className="text-xs text-[#b0b2b9]">
                    {c.customer_name || 'Client'} · Fee: {formatInr(Number(c.fee_paise || 0) / 100)}
                  </p>
                  {c.rashi && (
                    <p className="text-xs text-[#d3ac69] mt-1">
                      Rashi: {c.rashi} · Nakshatra: {c.nakshatra || '—'} · Place: {c.place || '—'}
                    </p>
                  )}
                  {c.notes && <p className="text-xs text-[#88837a] mt-1">{c.notes}</p>}
                </div>
                <StatusBadge
                  tone={
                    c.status === 'completed'
                      ? 'success'
                      : c.status === 'rejected'
                        ? 'error'
                        : 'gold'
                  }
                >
                  {c.status}
                </StatusBadge>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#dbbc8224]">
                {c.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleStatus(c.id, 'accepted')}
                      className="btn-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> {t('pandit.accept')}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleStatus(c.id, 'rejected')}
                      className="btn-outline-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> {t('pandit.reject')}
                    </button>
                  </>
                )}
                {c.status === 'accepted' && (
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => handleStatus(c.id, 'completed')}
                    className="btn-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" /> {t('pandit.complete')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PanditEarningsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [amountInr, setAmountInr] = useState('');
  const [payoutDetails, setPayoutDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['pandit', 'earnings'],
    queryFn: panditApi.getPanditEarnings,
  });

  const handleWithdraw = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await panditApi.requestWithdrawal({
        amountInr: Number(amountInr),
        payoutMethod: 'upi',
        payoutDetails: payoutDetails.trim(),
      });
      setAmountInr('');
      setPayoutDetails('');
      toast.success('Withdrawal request submitted.');
      queryClient.invalidateQueries({ queryKey: ['pandit'] });
    } catch (err) {
      toast.error(err.message || 'Could not submit withdrawal.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">{t('pandit.earnings')}</h1>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-[#dbbc8236] bg-[#16181f] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">{t('pandit.totalEarnings')}</p>
          <p className="font-serif-display text-3xl text-[#efd18e] mt-1">
            {formatInr((data?.earnedPaise ?? 0) / 100)}
          </p>
        </div>
        <div className="border border-[#dbbc8236] bg-[#16181f] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">Pending Consultations</p>
          <p className="font-serif-display text-3xl text-[#f0ece4] mt-1">
            {formatInr((data?.pendingPaise ?? 0) / 100)}
          </p>
        </div>
        <div className="border border-[#efd18e66] bg-[#d3ac6914] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#efd18e]">Available to Withdraw</p>
          <p className="font-serif-display text-3xl text-[#efd18e] mt-1">
            {formatInr((data?.availableBalancePaise ?? 0) / 100)}
          </p>
        </div>
      </div>

      <form onSubmit={handleWithdraw} className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[#d3ac69]" /> {t('pandit.withdraw')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="number"
            min="100"
            required
            placeholder="Amount in ₹ (min 100)"
            className="input-celestial"
            value={amountInr}
            onChange={(e) => setAmountInr(e.target.value)}
          />
          <input
            type="text"
            required
            placeholder="UPI ID or Bank account details"
            className="input-celestial"
            value={payoutDetails}
            onChange={(e) => setPayoutDetails(e.target.value)}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="btn-gold px-6 py-2.5 inline-flex items-center gap-2 cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit withdrawal
        </button>
      </form>

      {(data?.withdrawals || []).length > 0 && (
        <div className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-2">
          <h3 className="text-xs uppercase tracking-[0.14em] text-[#d3ac69]">Withdrawal History</h3>
          {data.withdrawals.map((w) => (
            <div key={w.id} className="flex justify-between text-xs py-2 border-b border-[#dbbc8220] last:border-b-0">
              <span>{formatInr(Number(w.amount_paise) / 100)} · {w.payout_details}</span>
              <span className="text-[#88837a]">{formatDateTimeIST(w.created_at)} · {w.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PanditProfilePage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['pandit', 'profile'],
    queryFn: panditApi.getPanditProfile,
  });

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  if (isLoading) return <Spinner label={t('common.loading')} />;

  const profile = data?.profile;
  const current = form || {
    name: profile?.name || '',
    experienceYears: String(profile?.experienceYears ?? 0),
    consultationFeeInr: String(profile?.consultationFeeInr ?? 499),
    areasOfExpertise: (profile?.areasOfExpertise || []).join(', '),
    languagesKnown: (profile?.languagesKnown || []).join(', '),
    bio: profile?.bio || '',
    profilePicture: profile?.profilePicture || '',
    isAvailable: Boolean(profile?.isAvailable),
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await panditApi.updatePanditProfile({
        name: current.name.trim(),
        experienceYears: Number(current.experienceYears || 0),
        consultationFeeInr: Number(current.consultationFeeInr || 499),
        areasOfExpertise: current.areasOfExpertise,
        languagesKnown: current.languagesKnown,
        bio: current.bio,
        profilePicture: current.profilePicture || null,
        isAvailable: current.isAvailable,
      });
      toast.success('Profile updated.');
      queryClient.invalidateQueries({ queryKey: ['pandit'] });
    } catch (err) {
      toast.error(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">{t('pandit.profile')}</h1>
      <form onSubmit={handleSave} className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="text"
            className="input-celestial"
            placeholder="Full name"
            value={current.name}
            onChange={(e) => setForm({ ...current, name: e.target.value })}
          />
          <input
            type="number"
            min="0"
            className="input-celestial"
            placeholder="Years of experience"
            value={current.experienceYears}
            onChange={(e) => setForm({ ...current, experienceYears: e.target.value })}
          />
          <input
            type="number"
            min="0"
            className="input-celestial"
            placeholder="Consultation fee (₹)"
            value={current.consultationFeeInr}
            onChange={(e) => setForm({ ...current, consultationFeeInr: e.target.value })}
          />
          <input
            type="url"
            className="input-celestial"
            placeholder="Profile picture URL"
            value={current.profilePicture}
            onChange={(e) => setForm({ ...current, profilePicture: e.target.value })}
          />
          <input
            type="text"
            className="input-celestial"
            placeholder="Expertise (comma separated)"
            value={current.areasOfExpertise}
            onChange={(e) => setForm({ ...current, areasOfExpertise: e.target.value })}
          />
          <input
            type="text"
            className="input-celestial"
            placeholder="Languages (comma separated)"
            value={current.languagesKnown}
            onChange={(e) => setForm({ ...current, languagesKnown: e.target.value })}
          />
        </div>
        <textarea
          rows={4}
          className="input-celestial resize-none"
          placeholder="Professional bio"
          value={current.bio}
          onChange={(e) => setForm({ ...current, bio: e.target.value })}
        />
        <label className="flex items-center gap-2 text-xs text-[#b0b2b9] cursor-pointer">
          <input
            type="checkbox"
            checked={current.isAvailable}
            onChange={(e) => setForm({ ...current, isAvailable: e.target.checked })}
          />
          Available for new consultation requests
        </label>
        <button
          type="submit"
          disabled={saving}
          className="btn-gold px-6 py-3 inline-flex items-center gap-2 cursor-pointer"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}
