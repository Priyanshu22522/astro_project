import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext';

export default function LanguageSwitcher({ compact = false, light = false }) {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const current = LANGUAGE_OPTIONS.find((o) => o.code === language) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select language (current: ${current.name})`}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2 text-xs'
        } ${
          light
            ? 'border-[#e6d7b8] bg-[#fffdf7] text-[#2b2418] hover:border-[#c9a050]'
            : 'border-[#dbbc8244] bg-[#161820] text-[#f0ece4] hover:border-[#efd18e]'
        }`}
      >
        <Globe className={`h-4 w-4 ${light ? 'text-[#a78045]' : 'text-[#d3ac69]'}`} />
        {!compact && <span className="font-medium">{current.native}</span>}
        {compact && <span className="font-semibold text-[11px]">{current.code.toUpperCase()}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            role="listbox"
            aria-label="Language options"
            className={`absolute right-0 top-full mt-2 w-56 max-h-80 overflow-y-auto rounded-xl border shadow-2xl z-50 py-1.5 ${
              light
                ? 'border-[#e6d7b8] bg-white text-[#231d14]'
                : 'border-[#dbbc8244] bg-[#151821] text-[#f0ece4]'
            }`}
          >
            <p
              className={`px-3.5 py-1.5 text-[10px] uppercase tracking-[0.16em] ${
                light ? 'text-[#8c7a5b]' : 'text-[#88837a]'
              }`}
            >
              Choose Language
            </p>
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = opt.code === language;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setLanguage(opt.code);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? light
                        ? 'bg-[#fff4d6] text-[#6d4f13] font-semibold'
                        : 'bg-[#d3ac6922] text-[#efd18e] font-semibold'
                      : light
                        ? 'hover:bg-[#faf5e8]'
                        : 'hover:bg-[#ffffff08]'
                  }`}
                >
                  <div className="flex flex-col leading-tight">
                    <span>{opt.native}</span>
                    <span
                      className={`text-[10px] ${
                        light ? 'text-[#8c7a5b]' : 'text-[#88837a]'
                      }`}
                    >
                      {opt.name}
                    </span>
                  </div>
                  {active && <Check className="h-4 w-4 text-[#d3ac69] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
