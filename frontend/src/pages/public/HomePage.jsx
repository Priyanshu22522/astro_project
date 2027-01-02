import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router';
import { ArrowRight, ChevronDown, Heart, Plus, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import * as usersApi from '../../api/users';
import { FAQ_ITEMS, MEMBERSHIP_PLANS, REMEDY_PRODUCTS } from '../../data/catalog';
import { formatInr } from '../../utils/format';
import { savePendingBirthProfile } from '../../utils/pendingBirthProfile';
import BirthProfileForm from '../../components/shared/BirthProfileForm';
import { CosmicWheel, DecorativeDiamondChart } from '../../components/shared/CelestialCharts';
import TopAstrologersSection from '../../components/shared/TopAstrologersSection';
import { ShieldCheck, Star, Clock, MessageSquare } from 'lucide-react';

export default function HomePage() {
  const { isAuthenticated, birthProfile, setBirthProfile, user } = useAuth();
  const { addItem, toggleWishlist, isInWishlist } = useCart();
  const { t } = useLanguage();
  const { openConsultation } = useOutletContext();
  const [savingBirth, setSavingBirth] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const navigate = useNavigate();

  const handleBirthSubmit = async (payload) => {
    if (!isAuthenticated) {
      savePendingBirthProfile(payload);
      toast.success('Birth details saved temporarily — login or register to view your Kundli.');
      navigate('/auth-choice');
      return;
    }

    setSavingBirth(true);
    try {
      const result = await usersApi.saveBirthProfile(payload);
      setBirthProfile(result.birthProfile);
      toast.success('Birth details saved to your account.');
      navigate('/account/kundli');
    } catch (err) {
      toast.error(err.message || 'Could not save birth details.');
    } finally {
      setSavingBirth(false);
    }
  };

  return (
    <div id="top">
      {/* HERO */}
      <section className="hero-surface">
        <div className="hero-grain" />
        <span className="hidden md:block absolute top-[19%] left-[4%] text-[#d5b88080] text-3xl pointer-events-none">
          ✧
        </span>
        <span className="hidden md:block absolute top-[12%] right-[5%] text-[#d5b88080] text-4xl pointer-events-none">
          ✦
        </span>

        <div className="relative z-10 max-w-[1160px] mx-auto px-5 sm:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="eyebrow">
              <span className="eyebrow-line" />
              {t('home.eyebrow')}
            </p>
            <h1 className="font-serif-display text-5xl sm:text-6xl lg:text-[68px] leading-[1.03] tracking-tight text-[#f0ece4]">
              {t('home.title1')}
              <br />
              {t('home.title2')} <em className="italic text-[#efd18e]">{t('home.title3')}</em>
            </h1>
            <p className="text-base text-[#b0b2b9] leading-relaxed max-w-lg">
              {t('home.subtitle')}
            </p>

            <div id="kundli" className="pt-2">
              <BirthProfileForm
                compact
                heading={
                  isAuthenticated
                    ? t('home.formHeadingUpdate')
                    : t('home.formHeading')
                }
                initialValues={
                  birthProfile
                    ? { ...birthProfile, fullName: birthProfile.fullName || user?.name || '' }
                    : user?.name
                      ? { fullName: user.name }
                      : null
                }
                submitLabel={
                  isAuthenticated
                    ? t('home.saveBirthBtnAuth')
                    : t('home.saveBirthBtn')
                }
                submitting={savingBirth}
                onSubmit={handleBirthSubmit}
                note={
                  isAuthenticated
                    ? 'Saves securely to your personal account.'
                    : t('home.formNote')
                }
              />
            </div>
          </div>

          <div className="lg:col-span-6 relative flex flex-col items-center justify-center">
            <div className="relative w-full max-w-[460px] float-celestial">
              <CosmicWheel />
              <div className="hidden sm:flex items-center gap-3 absolute -bottom-3 left-2 border border-[#dbbc8255] bg-[#131419e8] backdrop-blur px-4 py-3 shadow-xl">
                <div className="h-9 w-9 rounded-full border border-[#d3ac6955] flex items-center justify-center text-[#efd18e]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-[#d3ac69]">
                    A map of your moment
                  </p>
                  <p className="font-serif-display text-sm text-[#f0ece4] leading-snug">
                    Written in the heavens.
                    <br />
                    Made uniquely yours.
                  </p>
                </div>
              </div>
              <div className="hidden sm:flex items-center justify-center text-center absolute top-3 right-0 h-20 w-20 rounded-full border border-[#efd18e66] bg-[#15171ee8] text-[8px] uppercase tracking-[0.18em] text-[#efd18e] leading-tight">
                The
                <br />
                Cosmic
                <br />
                Blueprint
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TALK TO INDIA'S TOP RATED ASTROLOGERS */}
      <TopAstrologersSection />

      {/* TRADITIONS */}
      <section id="traditions" className="max-w-[1160px] mx-auto px-6 py-24">
        <div className="text-center max-w-xl mx-auto space-y-4 mb-16">
          <p className="eyebrow justify-center">
            <span className="eyebrow-line" /> The wisdom within
          </p>
          <h2 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
            A little more <em className="italic text-[#efd18e]">in tune.</em>
          </h2>
          <p className="text-sm text-[#b0b2b9] leading-relaxed">
            Ancient celestial traditions, gently translated for a more grounded, intentional life.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="border border-[#dbbc8236] bg-[#16181f] p-8 flex flex-col gap-5 hover:border-[#d3ac6988] transition-colors">
            <span className="text-[11px] tracking-[0.2em] text-[#d3ac69]">01</span>
            <div className="w-24 h-24">
              <DecorativeDiamondChart className="w-full h-full" />
            </div>
            <h3 className="font-serif-display text-2xl text-[#f0ece4]">Your birth chart</h3>
            <p className="text-sm text-[#b0b2b9] leading-relaxed flex-1">
              Save your birth date, time, and geocoded coordinates to prepare for your sidereal reading.
            </p>
            <a href="#kundli" className="text-xs uppercase tracking-[0.14em] text-[#efd18e] inline-flex items-center gap-2 hover:gap-3 transition-all">
              Explore your chart <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </article>

          <article className="border border-[#dbbc8236] bg-[#16181f] p-8 flex flex-col gap-5 hover:border-[#d3ac6988] transition-colors">
            <span className="text-[11px] tracking-[0.2em] text-[#d3ac69]">02</span>
            <div className="h-24 flex items-center text-6xl text-[#efd18e] font-serif-display">☼</div>
            <h3 className="font-serif-display text-2xl text-[#f0ece4]">Daily guidance</h3>
            <p className="text-sm text-[#b0b2b9] leading-relaxed flex-1">
              Small moments of clarity to help you move through each day with calm intention.
            </p>
            <Link to="/account/chat" className="text-xs uppercase tracking-[0.14em] text-[#efd18e] inline-flex items-center gap-2 hover:gap-3 transition-all">
              Find your rhythm <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>

          <article className="border border-[#dbbc8236] bg-[#16181f] p-8 flex flex-col gap-5 hover:border-[#d3ac6988] transition-colors">
            <span className="text-[11px] tracking-[0.2em] text-[#d3ac69]">03</span>
            <div className="h-24 flex items-center text-6xl text-[#efd18e] font-serif-display">☾</div>
            <h3 className="font-serif-display text-2xl text-[#f0ece4]">Personal rituals</h3>
            <p className="text-sm text-[#b0b2b9] leading-relaxed flex-1">
              Meaningful practices and considered remedies, chosen with your chart in mind.
            </p>
            <Link to="/shop" className="text-xs uppercase tracking-[0.14em] text-[#efd18e] inline-flex items-center gap-2 hover:gap-3 transition-all">
              Discover the rituals <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>
        </div>
      </section>

      {/* MEMBERSHIP */}
      <section id="membership" className="border-y border-[#dbbc822b] bg-[#14161c] py-24 px-6">
        <div className="max-w-[1160px] mx-auto">
          <div className="text-center max-w-xl mx-auto space-y-4 mb-14">
            <p className="eyebrow justify-center">
              <span className="eyebrow-line" /> Guidance, at your own pace
            </p>
            <h2 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
              Make room for <em className="italic text-[#efd18e]">the stars.</em>
            </h2>
            <p className="text-sm text-[#b0b2b9]">
              Start with a daily question, or choose a little more space for the conversations that matter.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {MEMBERSHIP_PLANS.map((plan, idx) => (
              <article
                key={plan.id}
                className={`p-6 border flex flex-col gap-3 ${
                  plan.isFree
                    ? 'border-[#efd18e80] bg-[#d3ac6914]'
                    : 'border-[#dbbc8236] bg-[#181b22]'
                }`}
              >
                <span className="text-[10px] tracking-[0.2em] text-[#d3ac69]">0{idx + 1}</span>
                <h3 className="font-serif-display text-2xl text-[#f0ece4]">{plan.name}</h3>
                <p className="text-xs uppercase tracking-[0.14em] text-[#efd18e]">{plan.duration}</p>
                <p className="text-xs text-[#b0b2b9] flex-1">{plan.detail}</p>
                <button
                  type="button"
                  onClick={() => (plan.isFree ? navigate('/register') : openConsultation(plan.name))}
                  className="mt-3 text-[11px] uppercase tracking-[0.12em] text-[#efd18e] inline-flex items-center gap-1.5 hover:gap-2.5 transition-all cursor-pointer"
                >
                  {plan.isFree ? 'Start for free' : 'Explore plan'} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            ))}
          </div>

          <p className="text-center text-xs text-[#88837a] mt-6 inline-flex w-full items-center justify-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#d3ac69]" />
            Paid plan pricing and checkout will activate when Phase 5 (Plans & Payments API) launches.
          </p>

          {/* Referral Card */}
          <div className="mt-12 border border-[#dbbc824a] bg-gradient-to-r from-[#191c24] via-[#1f222b] to-[#191c24] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-1">
              <div className="h-12 w-12 rounded-full border border-[#d3ac6966] bg-[#d3ac6914] flex items-center justify-center text-[#efd18e]">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>
            <div className="md:col-span-8 space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">Good things travel</p>
              <h3 className="font-serif-display text-3xl text-[#f0ece4]">
                Share a little light. <em className="italic text-[#efd18e]">Receive a little back.</em>
              </h3>
              <p className="text-sm text-[#b0b2b9] leading-relaxed">
                Every member receives a unique referral code stored in PostgreSQL. Invite someone into the circle: they get 10% off their first eligible purchase, and you earn 10% on their first purchase and 5% after.
              </p>
            </div>
            <div className="md:col-span-3 flex flex-row md:flex-col gap-6 md:gap-3 md:items-end md:text-right border-t md:border-t-0 md:border-l border-[#dbbc822b] pt-4 md:pt-0 md:pl-6">
              <div>
                <strong className="block font-serif-display text-3xl text-[#efd18e]">10%</strong>
                <span className="text-[11px] uppercase tracking-[0.1em] text-[#b0b2b9]">first purchase</span>
              </div>
              <div>
                <strong className="block font-serif-display text-3xl text-[#efd18e]">5%</strong>
                <span className="text-[11px] uppercase tracking-[0.1em] text-[#b0b2b9]">future purchases</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HERITAGE */}
      <section id="heritage" className="grid grid-cols-1 lg:grid-cols-2 border-b border-[#dbbc822b]">
        <div
          className="heritage-image min-h-[380px] lg:min-h-[540px]"
          role="img"
          aria-label="A quiet, candlelit ritual with incense"
        />
        <div className="bg-[#111318] flex items-center px-6 sm:px-14 lg:px-20 py-16 lg:py-24">
          <div className="max-w-md space-y-6">
            <p className="eyebrow">
              <span className="eyebrow-line" /> A gentler kind of guidance
            </p>
            <h2 className="font-serif-display text-4xl sm:text-6xl leading-[1.06] text-[#f0ece4]">
              Not prediction.
              <br />
              <em className="italic text-[#efd18e]">Perspective.</em>
            </h2>
            <p className="text-sm text-[#b1aca3] leading-relaxed">
              We believe astrology is a mirror, not a map. A moment to pause, reconnect with yourself, and meet what comes next with a little more clarity.
            </p>
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.14em] text-[#d3ac69]">
              <span className="w-8 h-px bg-[#d3ac69]" />
              A practice rooted in tradition
            </div>
            <Link to="/shop" className="btn-outline-gold px-6 py-3.5 inline-flex items-center gap-2">
              Discover our approach <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* REMEDIES */}
      <section id="remedies" className="max-w-[1160px] mx-auto px-6 py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div className="space-y-3">
            <p className="eyebrow">
              <span className="eyebrow-line" /> Made for your moments
            </p>
            <h2 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
              Rituals for your <em className="italic text-[#efd18e]">everyday.</em>
            </h2>
            <p className="text-sm text-[#b0b2b9]">
              Thoughtful remedies to bring a little more intention to the spaces you inhabit.
            </p>
          </div>
          <Link to="/shop" className="text-xs uppercase tracking-[0.14em] text-[#efd18e] inline-flex items-center gap-2 shrink-0">
            Explore all remedies <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {REMEDY_PRODUCTS.map((product) => {
            const wished = isInWishlist(product.id);
            return (
              <article key={product.id} className="border border-[#dbbc8236] bg-[#16181f] flex flex-col overflow-hidden group">
                <div className="relative aspect-[4/3] overflow-hidden bg-[#1b1d24]">
                  <Link to={`/shop/${product.slug}`}>
                    <img
                      src={product.image}
                      alt={`${product.name} ritual product`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </Link>
                  <span className="absolute top-3 left-3 bg-[#131419e0] border border-[#dbbc8244] px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#efd18e]">
                    {product.tag}
                  </span>
                  <div className="absolute top-3 right-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => toggleWishlist(product)}
                      aria-label={`Save ${product.name} to wishlist`}
                      className={`h-9 w-9 rounded-full border flex items-center justify-center backdrop-blur transition-colors cursor-pointer ${
                        wished
                          ? 'bg-[#efd18e] border-[#efd18e] text-[#15120d]'
                          : 'bg-[#131419cc] border-[#dbbc8250] text-[#f0ece4] hover:border-[#efd18e]'
                      }`}
                    >
                      <Heart className="h-4 w-4" fill={wished ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => addItem(product)}
                      aria-label={`Add ${product.name} to your shield`}
                      className="h-9 w-9 rounded-full bg-[#131419cc] border border-[#dbbc8250] text-[#efd18e] flex items-center justify-center hover:bg-[#efd18e] hover:text-[#15120d] transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-6 flex flex-col flex-1 gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link to={`/shop/${product.slug}`} className="font-serif-display text-2xl text-[#f0ece4] hover:text-[#efd18e]">
                      {product.name}
                    </Link>
                    <span className="text-base text-[#efd18e]">{formatInr(product.price)}</span>
                  </div>
                  <p className="text-sm text-[#d7d1c7]">{product.subtitle}</p>
                  <p className="text-xs text-[#88837a] mb-4">{product.detail}</p>
                  <button
                    type="button"
                    onClick={() => addItem(product)}
                    className="mt-auto btn-outline-gold w-full py-3 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Add to your shield <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* WHY CHOOSE & HOW IT WORKS */}
      <section id="how-it-works" className="max-w-[1160px] mx-auto px-6 py-20 space-y-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            { icon: ShieldCheck, title: 'Admin-Verified Pandits', desc: 'Every live astrologer clears qualification and document verification before listing.' },
            { icon: Clock, title: 'Instant AI Guidance', desc: '2 free AI questions on signup, then ₹20 per question or unlimited membership plans.' },
            { icon: MessageSquare, title: '10+ Indian Languages', desc: 'Read and navigate comfortably across Hindi, Bengali, Marathi, Telugu, Tamil & more.' },
            { icon: Star, title: 'Secure Payments', desc: 'Verified Razorpay checkout and webhook reconciliation for every transaction.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-2xl border border-[#dbbc8230] bg-[#16181f] p-6 space-y-3">
                <div className="h-10 w-10 rounded-full border border-[#d3ac6955] bg-[#d3ac6918] flex items-center justify-center text-[#efd18e]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-serif-display text-xl text-[#f0ece4]">{item.title}</h3>
                <p className="text-xs text-[#b0b2b9] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Testimonials */}
        <div className="space-y-8">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <p className="eyebrow justify-center">
              <span className="eyebrow-line" /> Voices from our circle
            </p>
            <h2 className="font-serif-display text-4xl text-[#f0ece4]">
              Trusted by <em className="italic text-[#efd18e]">seekers across India.</em>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { name: 'Meera Nair', city: 'Kochi', quote: 'The calm presentation and Hindi/Malayalam language support made reading my chart effortless.' },
              { name: 'Vikramaditya Rao', city: 'Hyderabad', quote: 'Clean Kundli breakdown, zero clutter, and the AI companion answered my career questions thoughtfully.' },
              { name: 'Sneha Kulkarni', city: 'Pune', quote: 'Loved how transparent the free limits and wallet tokens are — no pushy popups or confusion.' },
            ].map((rev) => (
              <blockquote key={rev.name} className="rounded-2xl border border-[#dbbc822b] bg-[#151821] p-6 space-y-4">
                <div className="flex gap-1 text-[#efd18e]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-[#efd18e]" />
                  ))}
                </div>
                <p className="text-sm text-[#e0dcd2] leading-relaxed">“{rev.quote}”</p>
                <footer className="text-xs text-[#88837a]">
                  <span className="text-[#efd18e] font-medium">{rev.name}</span> · {rev.city}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* CONSULT BANNER */}
      <section className="consult-banner-surface py-24 px-6 text-center">
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="text-[#efd18e] text-lg tracking-[0.5em]">✧ ✦ ✧</div>
          <p className="eyebrow justify-center">A conversation written in the stars</p>
          <h2 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4] leading-tight">
            Some answers are best
            <br />
            found <em className="italic text-[#efd18e]">together.</em>
          </h2>
          <p className="text-sm text-[#b0b2b9] max-w-md mx-auto">
            Set aside a little time for a one-to-one conversation with a trusted Vedic astrologer.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => openConsultation('')}
              className="btn-gold px-8 py-4 inline-flex items-center gap-2 cursor-pointer"
            >
              Book a private consultation <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#88837a] pt-2">
            Thoughtful guidance, at your own pace
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-[920px] mx-auto px-6 py-24">
        <div className="space-y-3 mb-10">
          <p className="eyebrow">
            <span className="eyebrow-line" /> A few things to know
          </p>
          <h2 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
            Curious about <em className="italic text-[#efd18e]">the stars?</em>
          </h2>
        </div>

        <div className="divide-y divide-[#dbbc822e] border-y border-[#dbbc822e]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <article key={item.question}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <span className="font-serif-display text-xl text-[#f0ece4] group-hover:text-[#efd18e] transition-colors">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 text-[#d3ac69] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 text-sm text-[#b0b2b9] leading-relaxed max-w-2xl">
                    {item.answer}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
