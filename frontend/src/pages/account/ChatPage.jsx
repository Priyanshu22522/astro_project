import { Link } from 'react-router';
import { ArrowRight, MessageSquare, Shield } from 'lucide-react';
import { BackendPendingNotice, EmptyState } from '../../components/ui/Primitives';

export default function ChatPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> AI Astrology Companion
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Ask <em className="italic text-[#efd18e]">the stars.</em>
        </h1>
      </div>

      <BackendPendingNotice
        phase="Phase 3 · AI Chat & Daily Quota API"
        title="AI consultation endpoint not yet implemented"
        details="To deliver real chart-grounded responses with race-safe daily limits (1 free question/day), the backend needs `/api/v1/conversations`, `/api/v1/chat/quota`, and an AI provider key configured on the server."
      />

      <EmptyState
        icon={MessageSquare}
        title="Your consultation studio is ready"
        description="Once Phases 2 & 3 connect, you’ll ask questions directly against your saved Neon birth profile with curated remedy suggestions."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/account/kundli" className="btn-gold px-5 py-3 inline-flex items-center gap-2">
              View birth details <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/plans" className="btn-outline-gold px-5 py-3">
              Explore plans
            </Link>
          </div>
        }
      />

      <p className="text-xs text-[#88837a] flex items-center gap-2">
        <Shield className="h-3.5 w-3.5 text-[#d3ac69]" />
        Guidance is reflective and informational only — never a substitute for medical, legal, or financial advice.
      </p>
    </div>
  );
}
