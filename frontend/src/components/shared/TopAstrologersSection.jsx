import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { motion } from 'framer-motion';
import { ArrowRight, BadgeCheck, MessageCircle, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import * as panditApi from '../../api/pandit';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { formatInr } from '../../utils/format';

// Clearly labeled demo preview profiles shown alongside / until real approved Pandits exist.
// Demo profiles are NOT bookable as real Pandits.
const DEMO_ASTROLOGERS = [
  {
    id: 'demo-ananya',
    isDemo: true,
    name: 'Ananya Sharma',
    badge: 'Celebrity',
    avatar: 'https://randomuser.me/api/portraits/women/44.jpg',
    specializations: ['Vedic Astrology', 'Kundli'],
    languages: ['English', 'Hindi'],
    experienceYears: 15,
    rating: 4.9,
    consultations: 3420,
    feeInr: 499,
    online: true,
  },
  {
    id: 'demo-rahul',
    isDemo: true,
    name: 'Rahul Joshi',
    badge: 'Top Choice',
    avatar: 'https://randomuser.me/api/portraits/men/32.jpg',
    specializations: ['Numerology', 'Vastu'],
    languages: ['Hindi', 'English'],
    experienceYears: 12,
    rating: 4.8,
    consultations: 2180,
    feeInr: 399,
    online: true,
  },
  {
    id: 'demo-priya',
    isDemo: true,
    name: 'Priya Verma',
    badge: 'Rising Star',
    avatar: 'https://randomuser.me/api/portraits/women/68.jpg',
    specializations: ['Tarot', 'Horoscope'],
    languages: ['English', 'Hindi'],
    experienceYears: 8,
    rating: 4.9,
    consultations: 1640,
    feeInr: 349,
    online: true,
  },
  {
    id: 'demo-arjun',
    isDemo: true,
    name: 'Arjun Mishra',
    badge: 'Celebrity',
    avatar: 'https://randomuser.me/api/portraits/men/52.jpg',
    specializations: ['Vedic Astrology', 'KP Astrology'],
    languages: ['Hindi', 'Sanskrit'],
    experienceYears: 18,
    rating: 5.0,
    consultations: 4890,
    feeInr: 699,
    online: true,
  },
];

export default function TopAstrologersSection() {
  const { isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const { theme } = useTheme();
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: ['pandits', 'landing-preview'],
    queryFn: () => panditApi.listPandits({ available: 'true' }),
    staleTime: 60_000,
  });

  const realApproved = (data?.pandits || []).slice(0, 4).map((p) => ({
    id: p.id,
    isDemo: false,
    name: p.name,
    badge: 'Verified Pandit',
    avatar: p.profilePicture || '',
    specializations: (p.areasOfExpertise || []).slice(0, 3),
    languages: (p.languagesKnown || []).slice(0, 2),
    experienceYears: p.experienceYears,
    rating: p.ratingAvg || 4.8,
    consultations: p.completedConsultations ?? p.ratingCount ?? 0,
    feeInr: p.consultationFeeInr,
    online: Boolean(p.isAvailable),
  }));

  const cards =
    realApproved.length > 0
      ? [...realApproved, ...DEMO_ASTROLOGERS].slice(0, 4)
      : DEMO_ASTROLOGERS;

  const isLight = theme === 'light';

  const handleCardAction = (astro) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (astro.isDemo) {
      toast('This is a demo preview profile. Browse admin-approved Pandits to book.');
      navigate('/astrologers');
      return;
    }
    navigate('/astrologers');
  };

  return (
    <section
      id="astrologers"
      className={`py-20 px-5 sm:px-8 border-b ${
        isLight
          ? 'bg-gradient-to-b from-[#fffdf6] to-[#fff8e4] border-[#ebd9b0] text-[#1c170f]'
          : 'bg-gradient-to-b from-[#13161f] to-[#111318] border-[#dbbc822b] text-[#f0ece4]'
      }`}
    >
      <div className="max-w-[1200px] mx-auto space-y-10">
        {/* Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c7861e]">
              <span className="h-2 w-2 rounded-full bg-[#22c55e] animate-pulse" />
              {t('astro.liveNow', 'LIVE NOW')} · {t('astro.verified', 'Verified')}
            </p>
            <h2 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl leading-[1.06] tracking-tight">
              {t('astro.heading1', "Talk to India's")}{' '}
              <span className="text-[#c7861e] italic">
                {t('astro.heading2', 'Top Rated')}
              </span>{' '}
              {t('astro.heading3', 'Astrologers')}
            </h2>
            <p
              className={`text-sm sm:text-base max-w-xl leading-relaxed ${
                isLight ? 'text-[#5b4f3b]' : 'text-[#b0b2b9]'
              }`}
            >
              {t(
                'astro.desc',
                "Connect with experienced astrologers and get personalized guidance for your life's important questions."
              )}
            </p>
          </div>

          <Link
            to="/astrologers"
            className={`shrink-0 inline-flex items-center gap-2 rounded-full border px-6 py-3 text-sm font-medium transition-all hover:gap-3 ${
              isLight
                ? 'border-[#d8bc78] bg-white text-[#5d4210] hover:bg-[#fff4d1]'
                : 'border-[#dbbc8266] bg-[#191c25] text-[#efd18e] hover:border-[#efd18e]'
            }`}
          >
            {t('astro.viewAll', 'View All Astrologers')}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {cards.map((astro, idx) => (
            <motion.article
              key={astro.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
              whileHover={{ y: -5 }}
              onClick={() => handleCardAction(astro)}
              className={`group rounded-2xl border p-5 flex flex-col gap-3.5 transition-shadow cursor-pointer ${
                isLight
                  ? 'bg-white border-[#ebe2cd] shadow-[0_6px_24px_rgba(32,24,12,0.06)] hover:shadow-[0_14px_34px_rgba(199,134,30,0.16)]'
                  : 'bg-[#171a24] border-[#dbbc8230] shadow-lg hover:border-[#efd18e77]'
              }`}
            >
              {/* Avatar + Badge Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="relative">
                  <div
                    className={`h-16 w-16 rounded-full p-0.5 border-2 ${
                      astro.online ? 'border-[#22c55e]' : 'border-[#88837a]'
                    }`}
                  >
                    {astro.avatar ? (
                      <img
                        src={astro.avatar}
                        alt={astro.name}
                        loading="lazy"
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full rounded-full bg-[#d3ac6922] flex items-center justify-center font-serif-display text-xl text-[#efd18e]">
                        {(astro.name || 'A')[0]}
                      </div>
                    )}
                  </div>
                  <span
                    className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 ${
                      isLight ? 'border-white' : 'border-[#171a24]'
                    } ${astro.online ? 'bg-[#22c55e]' : 'bg-[#88837a]'}`}
                    title={astro.online ? 'Online' : 'Offline'}
                  />
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide ${
                    astro.isDemo
                      ? isLight
                        ? 'bg-[#fff3ce] text-[#8a6116]'
                        : 'bg-[#d3ac6922] text-[#efd18e]'
                      : 'bg-[#dcfce7] text-[#166534]'
                  }`}
                >
                  {astro.isDemo ? t('astro.demoBadge', 'Demo Profile') : astro.badge}
                </span>
              </div>

              {/* Name + Verified */}
              <div>
                <h3 className="font-semibold text-base flex items-center gap-1.5">
                  <span className="truncate">{astro.name}</span>
                  <BadgeCheck className="h-4 w-4 text-[#d3ac69] fill-[#d3ac6922] shrink-0" />
                </h3>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-[#6e614a]' : 'text-[#88837a]'}`}>
                  {(astro.languages || []).join(' · ') || 'Hindi · English'}
                </p>
              </div>

              {/* Specializations */}
              <div className="flex flex-wrap gap-1.5">
                {astro.specializations.map((spec) => (
                  <span
                    key={spec}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-medium border ${
                      isLight
                        ? 'bg-[#faf6ea] border-[#eadfc4] text-[#4b3e26]'
                        : 'bg-[#11131a] border-[#dbbc822b] text-[#d7d1c7]'
                    }`}
                  >
                    {spec}
                  </span>
                ))}
              </div>

              {/* Stats */}
              <div
                className={`flex items-center justify-between text-[11px] pt-2 border-t ${
                  isLight ? 'border-[#f0e8d4] text-[#5e523d]' : 'border-[#dbbc821e] text-[#b0b2b9]'
                }`}
              >
                <span>{astro.experienceYears} yrs exp</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#c7861e]">
                  <Star className="h-3 w-3 fill-[#f59e0b] text-[#f59e0b]" />
                  {Number(astro.rating).toFixed(1)} ({astro.consultations.toLocaleString()})
                </span>
              </div>

              {/* Price + CTA */}
              <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                <div>
                  <span className="text-xs font-bold">{formatInr(astro.feeInr)}</span>
                  <span className={`text-[10px] block ${isLight ? 'text-[#84775f]' : 'text-[#88837a]'}`}>
                    per session
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCardAction(astro);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f7d84e] to-[#e0b22c] px-4 py-2 text-xs font-semibold text-[#1a1409] hover:brightness-105 transition-all cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t('astro.chatNow', 'Chat Now')}
                </button>
              </div>
            </motion.article>
          ))}
        </div>

        {realApproved.length === 0 && (
          <p
            className={`text-center text-[11px] ${
              isLight ? 'text-[#84775f]' : 'text-[#88837a]'
            }`}
          >
            Showing preview demo profiles until verified Pandits are approved in the Admin Panel.
          </p>
        )}
      </div>
    </section>
  );
}
