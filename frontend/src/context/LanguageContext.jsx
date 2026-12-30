import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'na_language';
const VALID_LANGS = ['en', 'hi', 'sa'];

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'hi', label: 'हिन्दी', name: 'हिन्दी (Hindi)' },
  { code: 'sa', label: 'संस्कृतम्', name: 'संस्कृतम् (Sanskrit)' },
];

const TRANSLATIONS = {
  en: {
    // Announcement & Nav
    'announce.text': 'A little clarity for your cosmic journey',
    'announce.cta': 'Begin your free reading',
    'nav.kundli': 'Kundli study',
    'nav.shop': 'The remedies',
    'nav.plans': 'Membership',
    'nav.heritage': 'Our heritage',
    'nav.consult': 'Book a consultation',
    'nav.signin': 'Sign in',
    'nav.join': 'Join',
    'nav.register': 'Register',
    'nav.account': 'Account',
    'nav.admin': 'Admin',
    // Footer
    'footer.tagline': 'A quieter way to explore the wisdom of the stars, and the wisdom within.',
    'footer.explore': 'Explore',
    'footer.shop': 'Celestial shop',
    'footer.account': 'Account',
    'footer.createAccount': 'Create account',
    'footer.dashboard': 'My dashboard',
    'footer.consultations': 'Consultations',
    'footer.noteTitle': 'A little note',
    'footer.note':
      'Astrology is for reflection and personal insight. It is not a substitute for professional medical, legal, or financial advice.',
    'footer.madeWith': 'Made with intention',
    'footer.backTop': 'Back to the beginning ↑',
    // Account Sidebar
    'acct.sanctuary': 'My Sanctuary',
    'acct.dashboard': 'Dashboard',
    'acct.profile': 'Profile & Birth Details',
    'acct.kundli': 'My Kundli',
    'acct.chat': 'AI Consultation',
    'acct.orders': 'Orders',
    'acct.bookings': 'Bookings & Plans',
    'acct.referrals': 'Referrals & Wallet',
    'acct.adminPanel': 'Admin Panel',
    'acct.signout': 'Sign out',
    // Chat Page
    'chat.eyebrow': 'AI Astrology Companion',
    'chat.title1': 'Ask',
    'chat.title2': 'the stars.',
    'chat.newKundli': 'New Kundli',
    'chat.yourKundlis': 'Your Kundlis',
    'chat.placeholder': 'Ask a question about your chart, career, calm, or timing…',
    'chat.send': 'Send',
    'chat.replyLangNote': 'AI will reply in English',
  },
  hi: {
    // Announcement & Nav
    'announce.text': 'आपकी ब्रह्मांडीय यात्रा के लिए थोड़ी स्पष्टता',
    'announce.cta': 'निःशुल्क रीडिंग शुरू करें',
    'nav.kundli': 'कुंडली अध्ययन',
    'nav.shop': 'उपाय सामग्री',
    'nav.plans': 'सदस्यता',
    'nav.heritage': 'हमारी विरासत',
    'nav.consult': 'परामर्श बुक करें',
    'nav.signin': 'साइन इन',
    'nav.join': 'जुड़ें',
    'nav.register': 'पंजीकरण',
    'nav.account': 'मेरा खाता',
    'nav.admin': 'एडमिन',
    // Footer
    'footer.tagline': 'तारों के ज्ञान और अपने भीतर की समझ को जानने का एक शांत मार्ग।',
    'footer.explore': 'अन्वेषण करें',
    'footer.shop': 'ज्योतिष स्टोर',
    'footer.account': 'खाता',
    'footer.createAccount': 'खाता बनाएं',
    'footer.dashboard': 'मेरा डैशबोर्ड',
    'footer.consultations': 'परामर्श',
    'footer.noteTitle': 'एक छोटा संदेश',
    'footer.note':
      'ज्योतिष आत्म-चिंतन और व्यक्तिगत मार्गदर्शन के लिए है। यह चिकित्सकीय, कानूनी या वित्तीय सलाह का विकल्प नहीं है।',
    'footer.madeWith': 'सद्भावना के साथ निर्मित',
    'footer.backTop': 'ऊपर वापस जाएं ↑',
    // Account Sidebar
    'acct.sanctuary': 'मेरा आश्रय',
    'acct.dashboard': 'डैशबोर्ड',
    'acct.profile': 'प्रोफ़ाइल और जन्म विवरण',
    'acct.kundli': 'मेरी कुंडली',
    'acct.chat': 'AI ज्योतिष चैट',
    'acct.orders': 'मेरे ऑर्डर',
    'acct.bookings': 'बुकिंग और प्लान',
    'acct.referrals': 'रेफरल और वॉलेट',
    'acct.adminPanel': 'एडमिन पैनल',
    'acct.signout': 'साइन आउट',
    // Chat Page
    'chat.eyebrow': 'AI ज्योतिष साथी',
    'chat.title1': 'पूछें',
    'chat.title2': 'सितारों से।',
    'chat.newKundli': 'नई कुंडली',
    'chat.yourKundlis': 'आपकी कुंडलियाँ',
    'chat.placeholder': 'अपनी कुंडली, करियर, शांति या समय से जुड़ा कोई प्रश्न पूछें…',
    'chat.send': 'भेजें',
    'chat.replyLangNote': 'AI हिन्दी में उत्तर देगा',
  },
  sa: {
    // Announcement & Nav
    'announce.text': 'भवतः ज्योतिषयात्रायां किञ्चित् स्पष्टता',
    'announce.cta': 'निःशुल्कं पठनम् आरभताम्',
    'nav.kundli': 'कुण्डली अध्ययनम्',
    'nav.shop': 'उपायवस्तूनि',
    'nav.plans': 'सदस्यत्वम्',
    'nav.heritage': 'अस्माकं परम्परा',
    'nav.consult': 'परामर्शं निश्चिनुत',
    'nav.signin': 'प्रवेशः',
    'nav.join': 'योजयन्तु',
    'nav.register': 'पञ्जीकरणम्',
    'nav.account': 'मम खाते',
    'nav.admin': 'प्रबन्धकः',
    // Footer
    'footer.tagline': 'नक्षत्राणां ज्ञानम् अन्तःप्रज्ञां च ज्ञातुं शान्तः मार्गः।',
    'footer.explore': 'अन्वेषणम्',
    'footer.shop': 'ज्योतिषापणः',
    'footer.account': 'खाता',
    'footer.createAccount': 'खातां रचयन्तु',
    'footer.dashboard': 'मम पटलम्',
    'footer.consultations': 'परामर्शाः',
    'footer.noteTitle': 'लघुसूचना',
    'footer.note':
      'ज्योतिषम् आत्मचिन्तनाय व्यक्तिगतमार्गदर्शनाय च अस्ति। इदं वैद्यकीयस्य, विधिकस्य वा आर्थिकपरामर्शस्य विकल्पः नास्ति।',
    'footer.madeWith': 'सद्भावेन निर्मितम्',
    'footer.backTop': 'आरम्भं प्रति गच्छतु ↑',
    // Account Sidebar
    'acct.sanctuary': 'मम आश्रयः',
    'acct.dashboard': 'मुख्यपटलम्',
    'acct.profile': 'परिचयः जन्मविवरणं च',
    'acct.kundli': 'मम कुण्डली',
    'acct.chat': 'AI ज्योतिषसंवादः',
    'acct.orders': 'मम आदेशाः',
    'acct.bookings': 'आरक्षणं योजनाश्च',
    'acct.referrals': 'सन्दर्भः कोषश्च',
    'acct.adminPanel': 'प्रबन्धकपटलम्',
    'acct.signout': 'निर्गच्छतु',
    // Chat Page
    'chat.eyebrow': 'AI ज्योतिषसहचरः',
    'chat.title1': 'पृच्छन्तु',
    'chat.title2': 'नक्षत्राणि।',
    'chat.newKundli': 'नूतना कुण्डली',
    'chat.yourKundlis': 'भवतः कुण्डल्यः',
    'chat.placeholder': 'स्वकुण्डलीं, कार्यक्षेत्रं, शान्तिं वा कालं विषये प्रश्नं पृच्छतु…',
    'chat.send': 'प्रेषयतु',
    'chat.replyLangNote': 'AI संस्कृतभाषायाम् उत्तरं दास्यति',
  },
};

const LanguageContext = createContext(null);

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return VALID_LANGS.includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = useCallback((lang) => {
    if (!VALID_LANGS.includes(lang)) return;
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = useCallback(
    (key, fallback) => TRANSLATIONS[language]?.[key] ?? TRANSLATIONS.en[key] ?? fallback ?? key,
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, options: LANGUAGE_OPTIONS }}>
      {children}
    </LanguageContext.Provider>
  );
}
