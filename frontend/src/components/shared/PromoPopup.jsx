import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const SESSION_KEY = 'na_promo_popup_seen_v1';

export default function PromoPopup() {
  const { isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === '1') return;
    } catch {
      // ignore storage issues
    }
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const dismiss = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleCta = () => {
    dismiss();
    navigate(isAuthenticated ? '/account/chat' : '/login');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promo-popup-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative w-full max-w-[820px] rounded-[28px] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.45)] border border-[#ebd7a4]"
            style={{
              background:
                'radial-gradient(circle at 82% 45%, #fff0a8 0%, #fff8dc 38%, #fffdf5 75%)',
            }}
          >
            {/* Subtle decorative astrology chart wheel SVG */}
            <svg
              aria-hidden="true"
              viewBox="0 0 420 420"
              className="pointer-events-none absolute -right-12 -top-10 w-[440px] h-[440px] opacity-40"
              fill="none"
            >
              <circle cx="210" cy="210" r="190" stroke="#e4c56e" strokeWidth="1.2" />
              <circle cx="210" cy="210" r="145" stroke="#e4c56e" strokeWidth="1" />
              <circle cx="210" cy="210" r="95" stroke="#e4c56e" strokeWidth="1" />
              {Array.from({ length: 12 }).map((_, i) => {
                const rad = (i * 30 * Math.PI) / 180;
                const x1 = 210 + Math.cos(rad) * 95;
                const y1 = 210 + Math.sin(rad) * 95;
                const x2 = 210 + Math.cos(rad) * 190;
                const y2 = 210 + Math.sin(rad) * 190;
                return (
                  <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e4c56e" strokeWidth="0.9" />
                );
              })}
            </svg>

            {/* Close Button */}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close promotional popup"
              className="absolute top-4 right-4 z-20 h-9 w-9 rounded-full bg-white/90 border border-[#e6d6a8] text-[#2b2418] hover:bg-[#fff2be] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center p-7 sm:p-11">
              {/* Left Copy */}
              <div className="md:col-span-7 space-y-5 text-[#1c170f]">
                <div className="inline-flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#f8d74f] to-[#d3a038] flex items-center justify-center shadow-sm">
                    <Sparkles className="h-5 w-5 text-[#1b1408]" />
                  </div>
                  <span className="font-serif-display text-2xl font-semibold tracking-tight text-[#1e180f]">
                    Nakshatra Aura
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2
                    id="promo-popup-title"
                    className="text-2xl sm:text-3xl font-medium text-[#2c2417] leading-tight"
                  >
                    {t('promo.title', 'Discover Your Cosmic Journey')}
                  </h2>
                  <p className="text-4xl sm:text-6xl font-extrabold tracking-tight text-[#18130a] leading-none">
                    {t('promo.highlight', 'FIRST CHAT FREE')}
                  </p>
                </div>

                <p className="text-sm sm:text-base text-[#5a4e39] max-w-md leading-relaxed">
                  {t(
                    'promo.desc',
                    'Connect with expert astrologers and discover personalized guidance for your life.'
                  )}
                </p>

                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={handleCta}
                  className="inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-[#f7d84e] via-[#f0c83b] to-[#e0b22c] px-8 py-4 text-base font-semibold text-[#1a1409] shadow-[0_12px_30px_rgba(224,178,44,0.4)] hover:brightness-105 transition-all cursor-pointer"
                >
                  <span>{t('promo.cta', 'Chat Now')}</span>
                  <ArrowRight className="h-5 w-5" />
                </motion.button>
              </div>

              {/* Right Chat Conversation Preview */}
              <div className="hidden md:flex md:col-span-5 flex-col gap-3.5">
                <motion.div
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.18, duration: 0.4 }}
                  className="self-end flex items-end gap-2 max-w-[90%]"
                >
                  <div className="rounded-2xl rounded-br-sm bg-[#1f1c18] text-[#fdfaf2] px-4 py-3 text-xs shadow-lg">
                    <p className="font-medium">When will my career shift?</p>
                    <p className="text-[10px] text-[#c7beaa] mt-1 text-right">11:24 AM</p>
                  </div>
                  <div className="h-8 w-8 rounded-full bg-[#e6d6a8] border border-white flex items-center justify-center text-xs font-semibold text-[#3f3119] shrink-0">
                    S
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.34, duration: 0.4 }}
                  className="self-start flex items-start gap-2.5 max-w-[95%]"
                >
                  <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#f8d74f] to-[#d3a038] flex items-center justify-center shrink-0 shadow">
                    <Sparkles className="h-4 w-4 text-[#1b1408]" />
                  </div>
                  <div className="rounded-2xl rounded-bl-sm bg-[#fff09a] border border-[#ebd26f] text-[#241c0d] px-4 py-3 text-xs shadow-md leading-relaxed">
                    <p>Jupiter’s transit favors growth in the next 3 months. Stay focused on new opportunities.</p>
                    <p className="text-[10px] text-[#6d5a24] mt-1 text-right">11:25 AM</p>
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.48, duration: 0.4 }}
                  className="self-start flex items-start gap-2.5 max-w-[85%]"
                >
                  <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#f8d74f] to-[#d3a038] flex items-center justify-center shrink-0 shadow">
                    <Sparkles className="h-4 w-4 text-[#1b1408]" />
                  </div>
                  <div className="rounded-2xl rounded-bl-sm bg-[#fff09a] border border-[#ebd26f] text-[#241c0d] px-4 py-2.5 text-xs shadow-md">
                    <p>Your first chart reading is ready ✨</p>
                    <p className="text-[10px] text-[#6d5a24] mt-1 text-right">11:25 AM</p>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
