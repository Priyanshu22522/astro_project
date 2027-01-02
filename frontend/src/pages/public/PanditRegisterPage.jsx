import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, Loader2, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import * as panditApi from '../../api/pandit';
import { setAccessToken, setRefreshToken } from '../../api/client';

const SPECIALIZATIONS = [
  'Vedic Astrology',
  'Kundli Analysis',
  'Horoscope Reading',
  'Numerology',
  'Vastu Shastra',
  'Matchmaking',
  'Muhurta',
];

export default function PanditRegisterPage() {
  const { setUser } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    profilePicture: '',
    experienceYears: '5',
    areasOfExpertise: 'Career, Marriage, Finance',
    languagesKnown: 'Hindi, English, Sanskrit',
    specializations: ['Vedic Astrology', 'Kundli Analysis'],
    consultationFeeInr: '499',
    bio: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggleSpec = (spec) => {
    setForm((prev) => ({
      ...prev,
      specializations: prev.specializations.includes(spec)
        ? prev.specializations.filter((s) => s !== spec)
        : [...prev.specializations, spec],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      setError('Enter exactly 10 digits starting with 6–9 for mobile number.');
      return;
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await panditApi.registerPandit({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        profilePicture: form.profilePicture.trim() || null,
        experienceYears: Number(form.experienceYears || 0),
        areasOfExpertise: form.areasOfExpertise,
        languagesKnown: form.languagesKnown,
        specializations: form.specializations,
        consultationFeeInr: Number(form.consultationFeeInr || 499),
        bio: form.bio.trim(),
        language,
      });
      if (res.accessToken) setAccessToken(res.accessToken);
      if (res.refreshToken) setRefreshToken(res.refreshToken);
      if (res.user) setUser(res.user);
      toast.success('Pandit account created! Welcome to Nakshatra Aura.');
      navigate('/pandit', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create Pandit account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[780px] mx-auto px-5 sm:px-8 py-14 space-y-8">
      <div className="text-center space-y-3">
        <p className="eyebrow justify-center">
          <Sparkles className="h-3.5 w-3.5 text-[#d3ac69]" /> {t('pandit.portal')}
        </p>
        <h1 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
          {t('pandit.registerTitle')}
        </h1>
        <p className="text-sm text-[#b0b2b9] max-w-lg mx-auto">
          Offer Vedic consultations, manage client requests, set your own fee, and track earnings from one dedicated portal.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="border border-[#dbbc8240] bg-[#16181f] p-6 sm:p-8 space-y-5"
      >
        {error && (
          <p className="border border-[#d97c7655] bg-[#d97c7614] p-3 text-xs text-[#efa2a0]" role="alert">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              {t('auth.name')} *
            </label>
            <input
              type="text"
              required
              className="input-celestial"
              placeholder="Acharya / Pandit full name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              {t('auth.email')} *
            </label>
            <input
              type="email"
              required
              className="input-celestial"
              placeholder="pandit@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              {t('auth.phone')} *
            </label>
            <input
              type="tel"
              required
              inputMode="numeric"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              className="input-celestial"
              placeholder="9876543210"
              value={form.phone}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
              }
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              {t('auth.password')} *
            </label>
            <input
              type="password"
              required
              className="input-celestial"
              placeholder="Min 8 chars (letter + number)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Years of Experience *
            </label>
            <input
              type="number"
              min="0"
              max="80"
              required
              className="input-celestial"
              value={form.experienceYears}
              onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Consultation Charges (₹) *
            </label>
            <input
              type="number"
              min="0"
              max="100000"
              required
              className="input-celestial"
              value={form.consultationFeeInr}
              onChange={(e) => setForm({ ...form, consultationFeeInr: e.target.value })}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Profile Picture URL (optional)
            </label>
            <input
              type="url"
              className="input-celestial"
              placeholder="https://..."
              value={form.profilePicture}
              onChange={(e) => setForm({ ...form, profilePicture: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Areas of Expertise (comma separated)
            </label>
            <input
              type="text"
              className="input-celestial"
              value={form.areasOfExpertise}
              onChange={(e) => setForm({ ...form, areasOfExpertise: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Languages Known (comma separated)
            </label>
            <input
              type="text"
              className="input-celestial"
              value={form.languagesKnown}
              onChange={(e) => setForm({ ...form, languagesKnown: e.target.value })}
            />
          </div>
        </div>

        <div>
          <p className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-2">
            Specializations
          </p>
          <div className="flex flex-wrap gap-2">
            {SPECIALIZATIONS.map((spec) => {
              const active = form.specializations.includes(spec);
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => toggleSpec(spec)}
                  className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#d3ac69] border-[#d3ac69] text-[#15120d] font-medium'
                      : 'border-[#dbbc8240] text-[#d7d1c7] hover:border-[#efd18e]'
                  }`}
                >
                  {spec}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            Short Professional Bio *
          </label>
          <textarea
            rows={4}
            required
            minLength={10}
            className="input-celestial resize-none"
            placeholder="Share your lineage, training, and consultation approach…"
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Register as Pandit <ArrowRight className="h-4 w-4" />
        </button>

        <p className="text-center text-xs text-[#88837a]">
          Already registered?{' '}
          <Link to="/login" className="text-[#efd18e] hover:underline">
            {t('nav.signin')}
          </Link>
        </p>
      </form>
    </div>
  );
}
