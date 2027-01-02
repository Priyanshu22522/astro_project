import { Link } from 'react-router';
import { ArrowRight, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { loadPendingBirthProfile } from '../../utils/pendingBirthProfile';

export default function AuthChoicePage() {
  const { t } = useLanguage();
  const pending = loadPendingBirthProfile();

  return (
    <div className="max-w-[820px] mx-auto px-5 sm:px-8 py-16 lg:py-24 space-y-10">
      <div className="text-center space-y-4">
        <p className="eyebrow justify-center">
          <span className="eyebrow-line" /> {t('authChoice.eyebrow')}
        </p>
        <h1 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">
          {t('authChoice.title1')}{' '}
          <em className="italic text-[#efd18e]">{t('authChoice.title2')}</em>
        </h1>
        <p className="text-sm text-[#b0b2b9] max-w-lg mx-auto leading-relaxed">
          {t('authChoice.subtitle')}
        </p>
      </div>

      {pending && (
        <div className="border border-[#d3ac6955] bg-[#d3ac6912] p-4 text-xs text-[#efd18e] flex items-center justify-center gap-2 text-center">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>
            {pending.fullName || pending.name} · {pending.dob || pending.birthDate} ·{' '}
            {pending.placeName}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="border border-[#dbbc8240] bg-[#16181f] p-7 flex flex-col gap-4">
          <div className="h-11 w-11 rounded-full border border-[#d3ac6955] bg-[#d3ac6914] flex items-center justify-center text-[#efd18e]">
            <LogIn className="h-5 w-5" />
          </div>
          <h2 className="font-serif-display text-3xl text-[#f0ece4]">
            {t('authChoice.existingTitle')}
          </h2>
          <p className="text-sm text-[#b0b2b9] flex-1">{t('authChoice.existingDesc')}</p>
          <Link
            to="/login"
            state={{ from: { pathname: '/account/kundli' } }}
            className="btn-outline-gold w-full py-3.5 inline-flex items-center justify-center gap-2"
          >
            {t('authChoice.loginBtn')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="border border-[#efd18e77] bg-[#d3ac6914] p-7 flex flex-col gap-4">
          <div className="h-11 w-11 rounded-full border border-[#efd18e66] bg-[#d3ac6922] flex items-center justify-center text-[#efd18e]">
            <UserPlus className="h-5 w-5" />
          </div>
          <h2 className="font-serif-display text-3xl text-[#f0ece4]">
            {t('authChoice.newTitle')}
          </h2>
          <p className="text-sm text-[#d7d1c7] flex-1">{t('authChoice.newDesc')}</p>
          <Link
            to="/register"
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2"
          >
            {t('authChoice.registerBtn')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <p className="text-center text-xs text-[#88837a]">
        {t('authChoice.panditNote')}{' '}
        <Link to="/pandit/register" className="text-[#efd18e] hover:underline">
          {t('authChoice.panditLink')}
        </Link>
      </p>
    </div>
  );
}
