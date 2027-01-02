import { Link } from 'react-router';
import { Crown, Loader2, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function UsageLimitModal({
  isOpen,
  type = 'question',
  message,
  buying = false,
  onBuy,
  onClose,
}) {
  const { t } = useLanguage();
  if (!isOpen) return null;

  const isKundli = type === 'kundli';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="usage-limit-title"
        className="relative w-full max-w-md rounded-xl border border-[#efd18e66] bg-gradient-to-br from-[#231d36] via-[#1c1a2a] to-[#171620] p-7 shadow-2xl overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#d3ac6922] blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-[#8f74d826] blur-2xl"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="absolute top-4 right-4 p-1.5 rounded-full text-[#d8cfe8] hover:text-[#efd18e] hover:bg-white/5 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative space-y-5 text-center">
          <div className="mx-auto h-14 w-14 rounded-full border border-[#efd18e77] bg-gradient-to-br from-[#d3ac6933] to-[#8f74d833] flex items-center justify-center text-[#efd18e]">
            <Crown className="h-6 w-6" />
          </div>

          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#efd18e] inline-flex items-center gap-1.5">
              <Sparkles className="h-3 w-3" /> {t('limit.badge', 'Premium Access')}
            </p>
            <h2
              id="usage-limit-title"
              className="font-serif-display text-2xl sm:text-3xl text-[#f7f2e8] leading-snug"
            >
              {t('limit.title', 'Your free daily limit has been reached.')}
            </h2>
            <p className="text-sm text-[#cfc7dc] leading-relaxed">
              {message ||
                t(
                  'limit.subtitle',
                  'Upgrade your plan or purchase additional questions to continue enjoying Nakshatra Aura.'
                )}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <Link
              to="/plans"
              onClick={onClose}
              className="btn-gold w-full py-3 rounded-lg inline-flex items-center justify-center gap-2"
            >
              <Crown className="h-4 w-4" />
              {t('limit.viewPlans', 'View Subscription Plans')}
            </Link>

            {onBuy && (
              <button
                type="button"
                disabled={buying}
                onClick={onBuy}
                className="w-full py-3 rounded-lg border border-[#b99ff280] bg-[#8f74d81f] hover:bg-[#8f74d833] text-[#efe9ff] text-xs uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {buying && <Loader2 className="h-4 w-4 animate-spin" />}
                {isKundli
                  ? t('limit.buyKundli', 'Buy Extra Kundli (₹49)')
                  : t('limit.buyQuestion', 'Buy a Question (₹20)')}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 text-xs text-[#b8aec9] hover:text-[#f0ece4] cursor-pointer"
            >
              {t('limit.maybeLater', 'Maybe Later')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
