import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Loader2, Search, ShieldCheck, Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import * as panditApi from '../../api/pandit';
import { useAuth } from '../../context/AuthContext';
import { formatInr } from '../../utils/format';
import { EmptyState, Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AstrologersPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [q, setQ] = useState('');
  const [expertise, setExpertise] = useState('');
  const [language, setLanguage] = useState('');
  const [minExp, setMinExp] = useState('');
  const [maxFee, setMaxFee] = useState('');
  const [minRating, setMinRating] = useState('');

  const [bookingPandit, setBookingPandit] = useState(null);
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['pandits', { q, expertise, language, minExp, maxFee, minRating }],
    queryFn: () =>
      panditApi.listPandits({
        ...(q.trim() ? { q: q.trim() } : {}),
        ...(expertise.trim() ? { expertise: expertise.trim() } : {}),
        ...(language.trim() ? { language: language.trim() } : {}),
        ...(minExp ? { minExp } : {}),
        ...(maxFee ? { maxFee } : {}),
        ...(minRating ? { minRating } : {}),
      }),
  });

  const pandits = data?.pandits || [];

  const handleBook = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (user?.role !== 'customer') {
      toast.error('Please sign in with a customer account to request a consultation.');
      return;
    }
    setSubmitting(true);
    try {
      await panditApi.createCustomerConsultation({
        panditId: bookingPandit.id,
        topic: topic.trim(),
        notes: notes.trim() || null,
        preferredDate: preferredDate || null,
      });
      toast.success('Consultation request sent!');
      setBookingPandit(null);
      setTopic('');
      setNotes('');
      setPreferredDate('');
      queryClient.invalidateQueries({ queryKey: ['consultations'] });
    } catch (err) {
      toast.error(err.message || 'Could not submit consultation request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-14 space-y-8">
      <div className="space-y-2 text-center max-w-2xl mx-auto">
        <p className="eyebrow justify-center">
          <span className="eyebrow-line" /> Verified Vedic Practitioners
        </p>
        <h1 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
          Consult Our <em className="italic text-[#efd18e]">Astrologers.</em>
        </h1>
        <p className="text-sm text-[#b0b2b9]">
          Every Pandit listed below has been reviewed and approved by the Nakshatra Aura administration team.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 border border-[#dbbc8230] bg-[#151821] p-4">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-[#88837a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name or specialty…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="input-celestial pl-9"
          />
        </div>
        <input
          type="text"
          placeholder="Expertise (e.g. Career)"
          value={expertise}
          onChange={(e) => setExpertise(e.target.value)}
          className="input-celestial"
        />
        <input
          type="text"
          placeholder="Language (e.g. Hindi)"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="input-celestial"
        />
        <input
          type="number"
          min="0"
          placeholder="Min yrs exp"
          value={minExp}
          onChange={(e) => setMinExp(e.target.value)}
          className="input-celestial"
        />
        <input
          type="number"
          min="0"
          placeholder="Max fee (₹)"
          value={maxFee}
          onChange={(e) => setMaxFee(e.target.value)}
          className="input-celestial"
        />
      </div>

      {isLoading ? (
        <Spinner label="Finding verified astrologers…" />
      ) : pandits.length === 0 ? (
        <EmptyState
          title="No astrologers match your filters"
          description="Try clearing a filter or check back soon as new verified Pandits join Nakshatra Aura."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {pandits.map((p) => (
            <article
              key={p.id}
              className="border border-[#dbbc8236] bg-[#16181f] p-6 flex flex-col gap-4 hover:border-[#efd18e66] transition-colors"
            >
              <div className="flex items-start gap-3.5">
                {p.profilePicture ? (
                  <img
                    src={p.profilePicture}
                    alt={p.name}
                    className="h-14 w-14 rounded-full object-cover border border-[#d3ac6955]"
                  />
                ) : (
                  <div className="h-14 w-14 rounded-full border border-[#d3ac6955] bg-[#d3ac6918] flex items-center justify-center font-serif-display text-2xl text-[#efd18e] shrink-0">
                    {(p.name || 'P')[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-serif-display text-2xl text-[#f0ece4] truncate">{p.name}</h2>
                  <p className="text-xs text-[#9fc59b] inline-flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified · {p.experienceYears} yrs exp
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#b0b2b9] line-clamp-3 leading-relaxed flex-1">{p.bio}</p>

              <div className="flex flex-wrap gap-1.5">
                {(p.areasOfExpertise || []).slice(0, 3).map((ex) => (
                  <StatusBadge key={ex} tone="neutral">{ex}</StatusBadge>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#dbbc8220]">
                <span className="inline-flex items-center gap-1 text-[#efd18e]">
                  <Star className="h-3.5 w-3.5 fill-[#efd18e]" />
                  {Number(p.ratingAvg || 0).toFixed(1)} ({p.ratingCount || 0})
                </span>
                <span className="text-[#f0ece4] font-medium">
                  {formatInr(p.consultationFeeInr)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setBookingPandit(p)}
                className="btn-gold w-full py-2.5 cursor-pointer"
              >
                Request Consultation
              </button>
            </article>
          ))}
        </div>
      )}

      {bookingPandit && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setBookingPandit(null); }}
        >
          <div className="w-full max-w-md border border-[#dbbc8252] bg-[#16181f] p-6 space-y-4 relative">
            <button
              type="button"
              onClick={() => setBookingPandit(null)}
              aria-label="Close booking dialog"
              className="absolute top-4 right-4 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#d3ac69]">Request Consultation</p>
              <h2 className="font-serif-display text-2xl text-[#f0ece4] mt-0.5">{bookingPandit.name}</h2>
              <p className="text-xs text-[#88837a]">Fee: {formatInr(bookingPandit.consultationFeeInr)}</p>
            </div>
            <form onSubmit={handleBook} className="space-y-3">
              <input
                type="text"
                required
                minLength={3}
                placeholder="Topic (e.g. Career guidance, Marriage timing)"
                className="input-celestial"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
              <input
                type="date"
                className="input-celestial"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
              />
              <textarea
                rows={3}
                placeholder="Optional notes or questions"
                className="input-celestial resize-none"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <button
                type="submit"
                disabled={submitting}
                className="btn-gold w-full py-3 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Request
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
