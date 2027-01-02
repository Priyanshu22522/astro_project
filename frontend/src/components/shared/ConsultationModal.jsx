import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router';

export default function ConsultationModal({ isOpen, selectedPlan, onClose }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consult-modal-title"
        className="relative w-full max-w-md border border-[#dbbc8252] bg-[#171920] p-7 sm:p-8 shadow-2xl space-y-5"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close consultation dialog"
          className="absolute top-4 right-4 p-2 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="h-11 w-11 rounded-full border border-[#d3ac6955] bg-[#d3ac6914] flex items-center justify-center text-[#efd18e]">
          <Sparkles className="h-5 w-5" strokeWidth={1.5} />
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">A moment just for you</p>
          <h2 id="consult-modal-title" className="font-serif-display text-3xl text-[#f0ece4] mt-1.5">
            {selectedPlan ? (
              <>
                Explore the <em className="italic text-[#efd18e]">{selectedPlan.toLowerCase()}</em> plan.
              </>
            ) : (
              <>
                Let’s find your <em className="italic text-[#efd18e]">guiding star.</em>
              </>
            )}
          </h2>
          <p className="text-sm text-[#b0b2b9] mt-2 leading-relaxed">
            Connect directly with admin-verified Vedic Pandits or explore our membership plans for unlimited AI astrology guidance.
          </p>
        </div>

        <div className="space-y-2.5">
          <Link
            to="/astrologers"
            onClick={onClose}
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2"
          >
            Browse Verified Astrologers <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/plans"
            onClick={onClose}
            className="btn-outline-gold w-full py-3 inline-flex items-center justify-center gap-2"
          >
            View Subscription Plans
          </Link>
        </div>
      </div>
    </div>
  );
}
