import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { BrandLogo } from '../../components/ui/Primitives';
import LanguageSwitcher from '../../components/ui/LanguageSwitcher';

export default function AdminLoginPage() {
  const { adminLogin, user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both administrator email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await adminLogin({ email: email.trim(), password });
      toast.success('Admin session verified.');
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0e13] text-[#f0ece4] flex flex-col justify-between p-6 hero-surface">
      <div className="hero-grain" aria-hidden="true" />
      <div className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link
          to="/"
          className="text-xs uppercase tracking-[0.14em] text-[#b0b2b9] hover:text-[#efd18e] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {t('common.back')}
        </Link>
        <LanguageSwitcher compact />
      </div>

      <div className="relative z-10 max-w-md w-full mx-auto my-8 border border-[#dbbc8252] bg-[#14161ef2] backdrop-blur-md p-8 sm:p-9 shadow-2xl space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <BrandLogo compact />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-[#d3ac6955] bg-[#d3ac6914] text-[10px] uppercase tracking-[0.2em] text-[#efd18e]">
            <ShieldCheck className="h-3.5 w-3.5" /> {t('admin.restrictedPortal')}
          </div>
          <h1 className="font-serif-display text-3xl text-[#f0ece4]">
            {t('admin.loginTitle')}
          </h1>
          <p className="text-xs text-[#b0b2b9] leading-relaxed">
            {t('admin.loginSubtitle')}
          </p>
        </div>

        {user && ['admin', 'staff'].includes(user.role) && (
          <div className="border border-[#9fc59b55] bg-[#9fc59b14] p-3 text-xs text-[#b7ddb2] flex items-center justify-between gap-2">
            <span>Already signed in as {user.email}</span>
            <Link to="/admin" className="underline text-[#efd18e] shrink-0">
              Open Console
            </Link>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="border border-[#d97c7655] bg-[#d97c7618] px-3.5 py-2.5 text-xs text-[#efa2a0] flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="admin-email"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b0b2b9] mb-1.5"
            >
              {t('auth.email')}
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              className="input-celestial"
              placeholder="admin@nakshatraaura.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b0b2b9] mb-1.5"
            >
              {t('auth.password')}
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                required
                className="input-celestial pr-10"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#88837a] hover:text-[#efd18e] cursor-pointer"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Verifying…' : t('admin.loginBtn')}
          </button>
        </form>

        <p className="text-[11px] text-center text-[#88837a]">
          All administrator sign-ins are verified server-side and recorded in the audit log.
        </p>
      </div>

      <p className="relative z-10 text-center text-[11px] text-[#88837a]">
        © {new Date().getFullYear()} Nakshatra Aura · Role-Protected Administration
      </p>
    </div>
  );
}
