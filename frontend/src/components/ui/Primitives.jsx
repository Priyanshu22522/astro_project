import { Link } from 'react-router';

export function BrandLogo({ compact = false }) {
  return (
    <Link
      to="/"
      className={`inline-flex items-center shrink-0 relative z-10 ${
        compact ? 'w-[86px] h-[90px]' : 'w-[88px] h-[90px] md:w-[98px] md:h-[100px]'
      }`}
      aria-label="Nakshatra Aura — Traditions Célestes home"
    >
      <img
        src="/brand-logo.png"
        alt="Nakshatra Aura — Traditions Célestes"
        className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
      />
    </Link>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-[#b0b2b9]" role="status">
      <div className="h-7 w-7 rounded-full border-2 border-[#d3ac6944] border-t-[#efd18e] animate-spin" />
      <span className="text-xs uppercase tracking-[0.16em]">{label}</span>
    </div>
  );
}

export function StatusBadge({ tone = 'neutral', children }) {
  const styles = {
    gold: 'border-[#d3ac6966] bg-[#d3ac6918] text-[#efd18e]',
    success: 'border-[#9fc59b66] bg-[#9fc59b14] text-[#9fc59b]',
    error: 'border-[#d97c7666] bg-[#d97c7616] text-[#efa2a0]',
    neutral: 'border-[#dbbc8238] bg-[#191c24] text-[#b0b2b9]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] border ${styles[tone] || styles.neutral}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="border border-[#dbbc8236] bg-[#16181f] px-6 py-12 text-center flex flex-col items-center gap-3">
      {Icon && (
        <div className="h-12 w-12 rounded-full border border-[#d3ac6944] bg-[#d3ac6910] flex items-center justify-center text-[#efd18e] mb-1">
          <Icon className="h-5 w-5" strokeWidth={1.5} />
        </div>
      )}
      <h3 className="font-serif-display text-2xl text-[#f0ece4]">{title}</h3>
      {description && <p className="text-sm text-[#b0b2b9] max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function BackendPendingNotice({ phase, title, details }) {
  return (
    <div className="border border-[#d3ac694d] bg-[#d3ac690f] px-4 py-3.5 text-sm text-[#d8c49f] flex flex-col gap-1">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#efd18e]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#efd18e]" />
        Backend Pending · {phase}
      </div>
      {title && <p className="font-medium text-[#f0ece4]">{title}</p>}
      {details && <p className="text-xs text-[#b0b2b9] leading-relaxed">{details}</p>}
    </div>
  );
}
