import { Languages } from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext';

export default function LanguageSwitcher({ compact = false }) {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      className="inline-flex items-center border border-[#dbbc8240] bg-[#13151b]"
      role="group"
      aria-label="Select language"
    >
      {!compact && (
        <span className="pl-2 pr-1 text-[#d3ac69]" aria-hidden="true">
          <Languages className="h-3.5 w-3.5" />
        </span>
      )}
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            title={opt.name}
            onClick={() => setLanguage(opt.code)}
            aria-pressed={active}
            className={`px-2 py-1 text-[10px] tracking-[0.06em] transition-colors cursor-pointer ${
              active
                ? 'bg-[#d3ac69] text-[#15120d] font-semibold'
                : 'text-[#d7d1c7] hover:text-[#efd18e]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
