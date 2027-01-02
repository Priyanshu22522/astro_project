import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Loader2, Sparkles, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { clearPendingBirthProfile, loadPendingBirthProfile } from '../../utils/pendingBirthProfile';
import { DecorativeDiamondChart } from '../../components/shared/CelestialCharts';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
    email: z.string().trim().email('Enter a valid email address').or(z.literal('')).optional(),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^[6-9]\d{9}$/.test(val),
        'Enter exactly 10 digits starting with 6–9'
      )
      .optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .refine(
        (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
        'Password must include at least one letter and one number'
      ),
    referralCode: z.string().trim().max(32).optional(),
    rememberDevice: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.email?.trim() || data.phone?.trim()), {
    message: 'Provide at least an email address or a mobile number',
    path: ['email'],
  });

export default function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const refFromUrl = searchParams.get('ref') || '';

  const [pendingBirth, setPendingBirth] = useState(() => loadPendingBirthProfile());
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: pendingBirth?.name || '',
      referralCode: refFromUrl.toUpperCase(),
      rememberDevice: Boolean(pendingBirth?.rememberOnDevice),
    },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const payload = {
        name: values.name,
        password: values.password,
        rememberDevice: Boolean(values.rememberDevice),
        ...(values.email?.trim() ? { email: values.email.trim() } : {}),
        ...(values.phone?.trim() ? { phone: values.phone.trim() } : {}),
        ...(values.referralCode?.trim() ? { referralCode: values.referralCode.trim().toUpperCase() } : {}),
        ...(pendingBirth ? { birthProfile: pendingBirth } : {}),
      };

      await registerAccount(payload);
      if (pendingBirth) clearPendingBirthProfile();
      toast.success('Welcome to Nakshatra Aura — your account is ready.');
      navigate(pendingBirth ? '/account/kundli' : '/account', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Could not create your account.');
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
      <div className="hidden lg:flex lg:col-span-5 flex-col gap-6 pr-6">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Begin your journey
        </p>
        <h1 className="font-serif-display text-5xl text-[#f0ece4] leading-tight">
          Create your <em className="italic text-[#efd18e]">celestial</em> profile.
        </h1>
        <p className="text-sm text-[#b0b2b9] leading-relaxed">
          Your account securely stores your profile, birth details, saved addresses, and unique referral code in Neon PostgreSQL.
        </p>
        <div className="w-56 h-56 opacity-90">
          <DecorativeDiamondChart className="w-full h-full" />
        </div>
      </div>

      <div className="lg:col-span-7 border border-[#dbbc824a] bg-[#16181f] p-7 sm:p-10 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">Join Nakshatra Aura</p>
            <h2 className="font-serif-display text-3xl text-[#f0ece4] mt-0.5">Create account</h2>
          </div>
          <Link to="/login" className="text-xs text-[#efd18e] hover:underline">
            Already registered? Sign in
          </Link>
        </div>

        {pendingBirth && (
          <div className="mb-5 border border-[#d3ac6955] bg-[#d3ac6912] px-4 py-3 text-xs text-[#efd18e] flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Birth details ready to save atomically: <strong>{pendingBirth.birthDate}</strong>
                {pendingBirth.birthTime ? ` at ${pendingBirth.birthTime}` : ' (time unknown)'} ·{' '}
                {pendingBirth.placeName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearPendingBirthProfile();
                setPendingBirth(null);
              }}
              aria-label="Discard pending birth details"
              className="text-[#b0b2b9] hover:text-[#f0ece4] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {serverError && (
          <p className="mb-5 border border-[#d97c7655] bg-[#d97c7614] px-3.5 py-2.5 text-xs text-[#efa2a0]" role="alert">
            {serverError}
          </p>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="reg-name" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              className="input-celestial"
              placeholder="Your full name"
              {...register('name')}
            />
            {errors.name && <p className="text-xs text-[#efa2a0] mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-email" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                className="input-celestial"
                placeholder="you@example.com"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-[#efa2a0] mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Mobile number (10 digits)
              </label>
              <input
                id="reg-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                autoComplete="tel"
                className="input-celestial"
                placeholder="9876543210"
                {...register('phone', {
                  onChange: (e) => {
                    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                  },
                })}
              />
              {errors.phone && <p className="text-xs text-[#efa2a0] mt-1">{errors.phone.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-password" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                className="input-celestial"
                placeholder="At least 8 characters"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-[#efa2a0] mt-1">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-ref" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Referral code (optional)
              </label>
              <input
                id="reg-ref"
                type="text"
                className="input-celestial uppercase"
                placeholder="e.g. AURA2026"
                {...register('referralCode')}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#b0b2b9] cursor-pointer select-none pt-1">
            <input type="checkbox" className="accent-[#d3ac69]" {...register('rememberDevice')} />
            <span>Remember my session preferences on this device</span>
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isSubmitting ? 'Creating account…' : 'Create free account'}
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="text-center text-xs text-[#88837a] pt-2 border-t border-[#dbbc8224]">
          Are you a Vedic Pandit or Astrologer?{' '}
          <Link to="/pandit/register" className="text-[#efd18e] hover:underline">
            Register as a Pandit
          </Link>
        </p>
      </div>
    </div>
  );
}
