import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, KeyRound, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import * as authApi from '../../api/auth';
import * as usersApi from '../../api/users';
import { clearPendingBirthProfile, loadPendingBirthProfile } from '../../utils/pendingBirthProfile';
import { DecorativeDiamondChart } from '../../components/shared/CelestialCharts';

const PHONE_REGEX = /^(?:\+?91[\s-]?)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const identifierSchema = z
  .string()
  .trim()
  .min(3, 'Enter your email or 10-digit mobile number')
  .max(254)
  .refine(
    (val) => (val.includes('@') ? EMAIL_REGEX.test(val) : PHONE_REGEX.test(val)),
    'Enter a valid email or 10-digit Indian mobile number starting with 6–9'
  );

const passwordSchema = z.object({
  identifier: identifierSchema,
  password: z.string().min(1, 'Password is required'),
});

const otpRequestSchema = z.object({
  destination: identifierSchema,
});

const otpVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP code'),
});

export default function LoginPage() {
  const { login, verifyOtpLogin, setBirthProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/account';

  const [mode, setMode] = useState('password');
  const [serverError, setServerError] = useState('');
  const [otpStep, setOtpStep] = useState('request');
  const [otpDestination, setOtpDestination] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);

  const pendingBirth = loadPendingBirthProfile();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema) });

  const otpReqForm = useForm({ resolver: zodResolver(otpRequestSchema) });
  const otpVerifyForm = useForm({ resolver: zodResolver(otpVerifySchema) });

  const persistPendingBirthIfAny = async () => {
    if (!pendingBirth) return;
    try {
      const saved = await usersApi.saveBirthProfile(pendingBirth);
      setBirthProfile(saved.birthProfile);
      clearPendingBirthProfile();
      toast.success('Your pending birth chart details were saved to your account.');
    } catch {
      // Keep user signed in even if draft sync fails
    }
  };

  const onPasswordLogin = async (values) => {
    setServerError('');
    try {
      const result = await login({ identifier: values.identifier, password: values.password });
      const role = result?.user?.role;
      if (role === 'pandit') {
        toast.success('Welcome back, Pandit ji.');
        navigate('/pandit', { replace: true });
        return;
      }
      if (role === 'admin' || role === 'staff') {
        toast.success('Welcome back.');
        navigate('/admin', { replace: true });
        return;
      }
      const hadPending = Boolean(pendingBirth);
      await persistPendingBirthIfAny();
      toast.success('Welcome back.');
      navigate(hadPending ? '/account/kundli' : redirectTo, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Invalid credentials.');
    }
  };

  const onRequestOtp = async (values) => {
    setServerError('');
    setOtpLoading(true);
    try {
      const result = await authApi.requestOtp({ destination: values.destination, purpose: 'login' });
      setOtpDestination(values.destination);
      setDevOtp(result.devOtp || '');
      setOtpStep('verify');
      toast.success(
        result.devOtp
          ? 'OTP generated (development mode).'
          : 'OTP sent. Please check your phone or email.'
      );
    } catch (err) {
      setServerError(err.message || 'Could not request OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const onVerifyOtp = async (values) => {
    setServerError('');
    setOtpLoading(true);
    try {
      const result = await verifyOtpLogin({
        destination: otpDestination,
        code: values.code,
        purpose: 'login',
        ...(pendingBirth ? { birthProfile: pendingBirth, name: pendingBirth.name } : {}),
      });
      const role = result?.user?.role;
      if (role === 'pandit') {
        toast.success('Signed in successfully.');
        navigate('/pandit', { replace: true });
        return;
      }
      const hadPending = Boolean(pendingBirth);
      if (pendingBirth) clearPendingBirthProfile();
      toast.success('Signed in successfully.');
      navigate(hadPending ? '/account/kundli' : redirectTo, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Invalid OTP code.');
    } finally {
      setOtpLoading(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
      <div className="hidden lg:flex lg:col-span-5 flex-col gap-6 pr-6">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Return to your sanctuary
        </p>
        <h1 className="font-serif-display text-5xl text-[#f0ece4] leading-tight">
          Welcome back to the <em className="italic text-[#efd18e]">stars.</em>
        </h1>
        <p className="text-sm text-[#b0b2b9] leading-relaxed">
          Sign in with your email, phone number, or a one-time code to access your saved birth profile, addresses, and referral code.
        </p>
        <div className="w-56 h-56 opacity-90">
          <DecorativeDiamondChart className="w-full h-full" />
        </div>
      </div>

      <div className="lg:col-span-7 border border-[#dbbc824a] bg-[#16181f] p-7 sm:p-10 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">Sign in</p>
            <h2 className="font-serif-display text-3xl text-[#f0ece4] mt-0.5">Your account</h2>
          </div>
          <Link to="/register" className="text-xs text-[#efd18e] hover:underline">
            New here? Create account
          </Link>
        </div>

        {pendingBirth && (
          <div className="mb-5 border border-[#9fc59b44] bg-[#9fc59b12] px-4 py-2.5 text-xs text-[#9fc59b]">
            Birth details for <strong>{pendingBirth.name}</strong> ({pendingBirth.placeName}) will be saved automatically after sign-in.
          </div>
        )}

        <div className="grid grid-cols-2 border border-[#dbbc8236] mb-6" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'password'}
            onClick={() => { setMode('password'); setServerError(''); }}
            className={`py-2.5 text-xs uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              mode === 'password'
                ? 'bg-[#d3ac6922] text-[#efd18e]'
                : 'text-[#b0b2b9] hover:text-[#f0ece4]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" /> Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'otp'}
            onClick={() => { setMode('otp'); setServerError(''); }}
            className={`py-2.5 text-xs uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              mode === 'otp'
                ? 'bg-[#d3ac6922] text-[#efd18e]'
                : 'text-[#b0b2b9] hover:text-[#f0ece4]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> OTP Code
          </button>
        </div>

        {serverError && (
          <p className="mb-5 border border-[#d97c7655] bg-[#d97c7614] px-3.5 py-2.5 text-xs text-[#efa2a0]" role="alert">
            {serverError}
          </p>
        )}

        {mode === 'password' ? (
          <form onSubmit={handleSubmit(onPasswordLogin)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-identifier" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Email or mobile number
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                className="input-celestial"
                placeholder="you@example.com or 9876543210"
                {...register('identifier')}
              />
              {errors.identifier && (
                <p className="text-xs text-[#efa2a0] mt-1">{errors.identifier.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                className="input-celestial"
                placeholder="Enter your password"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-[#efa2a0] mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isSubmitting ? 'Signing in…' : 'Sign in'}
              {!isSubmitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        ) : otpStep === 'request' ? (
          <form onSubmit={otpReqForm.handleSubmit(onRequestOtp)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="otp-destination" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                Mobile number or email
              </label>
              <input
                id="otp-destination"
                type="text"
                className="input-celestial"
                placeholder="9876543210 or you@example.com"
                {...otpReqForm.register('destination')}
              />
              {otpReqForm.formState.errors.destination && (
                <p className="text-xs text-[#efa2a0] mt-1">
                  {otpReqForm.formState.errors.destination.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={otpLoading}
              className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {otpLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {otpLoading ? 'Sending OTP…' : 'Request 6-digit OTP'}
              {!otpLoading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        ) : (
          <form onSubmit={otpVerifyForm.handleSubmit(onVerifyOtp)} className="space-y-4" noValidate>
            <p className="text-xs text-[#b0b2b9]">
              OTP requested for <strong className="text-[#f0ece4]">{otpDestination}</strong>.{' '}
              <button
                type="button"
                onClick={() => { setOtpStep('request'); setDevOtp(''); }}
                className="text-[#efd18e] underline cursor-pointer"
              >
                Change
              </button>
            </p>

            {devOtp && (
              <div className="border border-[#d3ac6966] bg-[#d3ac6914] px-3.5 py-2.5 text-xs text-[#efd18e] flex items-center justify-between gap-2">
                <span>
                  <ShieldCheck className="h-3.5 w-3.5 inline mr-1.5" />
                  Dev mode OTP (no SMS provider connected): <strong>{devOtp}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => otpVerifyForm.setValue('code', devOtp)}
                  className="text-[10px] uppercase tracking-[0.12em] underline cursor-pointer shrink-0"
                >
                  Auto-fill
                </button>
              </div>
            )}

            <div>
              <label htmlFor="otp-code" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
                6-digit OTP code
              </label>
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="input-celestial tracking-[0.4em] text-center text-lg"
                placeholder="000000"
                {...otpVerifyForm.register('code')}
              />
              {otpVerifyForm.formState.errors.code && (
                <p className="text-xs text-[#efa2a0] mt-1">
                  {otpVerifyForm.formState.errors.code.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={otpLoading}
              className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {otpLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {otpLoading ? 'Verifying…' : 'Verify & sign in'}
              {!otpLoading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        )}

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
