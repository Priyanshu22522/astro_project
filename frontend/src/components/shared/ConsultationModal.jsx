import { useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router';
import { BackendPendingNotice } from '../ui/Primitives';

export default function ConsultationModal({ isOpen, selectedPlan, onClose }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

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
        className="relative w-full max-w-md border border-[#dbbc8252] bg-[#171920] p-7 sm:p-8 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close consultation dialog"
          className="absolute top-4 right-4 p-2 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="h-11 w-11 rounded-full border border-[#d3ac6955] bg-[#d3ac6914] flex items-center justify-center text-[#efd18e] mb-4">
          <Sparkles className="h-5 w-5" strokeWidth={1.5} />
        </div>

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

        <div className="mt-4">
          <BackendPendingNotice
            phase="Phase 5 · Bookings & Plans API"
            details="Consultation bookings are not yet stored on the backend. Create an account now to save your birth details in PostgreSQL so your profile is ready when bookings launch."
          />
        </div>

        <div className="mt-5 space-y-3">
          <div>
            <label htmlFor="consult-name" className="block text-xs uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Your name
            </label>
            <input
              id="consult-name"
              type="text"
              className="input-celestial"
              placeholder="How should we address you?"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="consult-email" className="block text-xs uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Email address
            </label>
            <input
              id="consult-email"
              type="email"
              className="input-celestial"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <Link
            to="/register"
            onClick={onClose}
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 mt-2"
          >
            Create free account & save profile <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <p className="text-[11px] text-[#88837a] mt-4">
          No dummy booking is saved — only real accounts and birth profiles are stored in Neon PostgreSQL.
        </p>
      </div>
    </div>
  );
}
