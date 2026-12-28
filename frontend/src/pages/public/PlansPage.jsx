import { useNavigate, useOutletContext } from 'react-router';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { MEMBERSHIP_PLANS } from '../../data/catalog';
import { BackendPendingNotice } from '../../components/ui/Primitives';

export default function PlansPage() {
  const { openConsultation } = useOutletContext();
  const navigate = useNavigate();

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-16 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <p className="eyebrow justify-center">
          <span className="eyebrow-line" /> Membership & Consultations
        </p>
        <h1 className="font-serif-display text-4xl sm:text-6xl text-[#f0ece4]">
          Make room for <em className="italic text-[#efd18e]">the stars.</em>
        </h1>
        <p className="text-sm text-[#b0b2b9]">
          Choose a pace that fits your reflection practice — from one free question daily to extended guidance plans.
        </p>
      </div>

      <BackendPendingNotice
        phase="Phase 5 · Subscriptions & Bookings API"
        title="Plan purchasing opens in Phase 5"
        details="Pricing tiers and Razorpay subscription checkout are not yet live on the backend. Register your free account now to save your birth profile and referral code."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {MEMBERSHIP_PLANS.map((plan, idx) => (
          <article
            key={plan.id}
            className={`border p-7 flex flex-col gap-4 ${
              plan.isFree
                ? 'border-[#efd18e80] bg-[#d3ac6912]'
                : 'border-[#dbbc8236] bg-[#16181f]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] tracking-[0.2em] text-[#d3ac69]">0{idx + 1}</span>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#efd18e] border border-[#d3ac6944] px-2.5 py-0.5">
                {plan.duration}
              </span>
            </div>
            <h2 className="font-serif-display text-3xl text-[#f0ece4]">{plan.name}</h2>
            <p className="text-sm text-[#b0b2b9]">{plan.description}</p>
            <ul className="space-y-2 border-t border-[#dbbc8224] pt-4 flex-1">
              {plan.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-2 text-sm text-[#d7d1c7]">
                  <Check className="h-4 w-4 text-[#9fc59b] shrink-0 mt-0.5" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => (plan.isFree ? navigate('/register') : openConsultation(plan.name))}
              className={`${plan.isFree ? 'btn-gold' : 'btn-outline-gold'} w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer`}
            >
              {plan.isFree ? 'Start free account' : `Explore ${plan.name}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>
        ))}

        <article className="border border-[#dbbc8236] bg-[#14161c] p-7 flex flex-col justify-center gap-4 text-center">
          <Sparkles className="h-7 w-7 text-[#efd18e] mx-auto" />
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">1-to-1 Consultation</h2>
          <p className="text-sm text-[#b0b2b9]">
            Prefer speaking with a Vedic practitioner directly? Private consultation scheduling arrives with Phase 5.
          </p>
          <button
            type="button"
            onClick={() => openConsultation('Private Consultation')}
            className="btn-outline-gold w-full py-3 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Learn more <ArrowRight className="h-4 w-4" />
          </button>
        </article>
      </div>
    </div>
  );
}
