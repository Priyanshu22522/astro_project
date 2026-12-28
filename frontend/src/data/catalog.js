// Reference catalog items mirrored from https://astro-y6r4.netlify.app/
// Note: Marked clearly in UI as preview catalog until Phase 4 (Catalog & Orders API) is implemented on the backend.

export const REMEDY_PRODUCTS = [
  {
    id: 'drishti-kavach',
    slug: 'drishti-kavach',
    name: 'Drishti Kavach',
    subtitle: '7-Day Agarbatti Shield',
    detail: 'Hand-rolled · Personal protection',
    description:
      'A calm, seven-day incense ritual hand-rolled with traditional botanicals to ground your living space and mark a quiet daily intention.',
    price: 349,
    mrp: 499,
    image: '/products/drishti-kavach.jpg',
    tag: 'Bestseller',
    highlights: [
      'Seven daily ritual sticks',
      'Hand-rolled with traditional resins',
      'Designed for morning or dusk intention',
    ],
  },
  {
    id: 'drishti-nashta',
    slug: 'drishti-nashta',
    name: 'Drishti Nashta',
    subtitle: 'Aura-cleansing Bath Salts',
    detail: 'Rock salt · Bhimseni camphor',
    description:
      'Unrefined Himalayan rock salt infused with Bhimseni camphor for an unhurried evening soak to unwind and reset.',
    price: 699,
    mrp: 899,
    image: '/products/drishti-nashta.jpg',
    tag: 'Ritual essential',
    highlights: [
      'Unrefined mineral rock salt base',
      'Subtle Bhimseni camphor aroma',
      'Ideal for weekly restoration rituals',
    ],
  },
  {
    id: 'kavach-tilak',
    slug: 'kavach-tilak',
    name: 'Kavach Tilak',
    subtitle: 'Protective Roll-on Oil',
    detail: 'Oud · Vetiver · Everyday calm',
    description:
      'A pocket-sized aromatic roll-on blending earthy vetiver and soft oud notes for a steady pause throughout the day.',
    price: 540,
    mrp: 690,
    image: '/products/kavach-tilak.jpg',
    tag: 'Made for you',
    highlights: [
      'Travel-friendly glass roll-on',
      'Warm oud and cooling vetiver notes',
      'Alcohol-free botanical oil base',
    ],
  },
];

export const MEMBERSHIP_PLANS = [
  {
    id: 'daily',
    name: 'Daily',
    duration: 'Free',
    detail: '1 question each day',
    description: 'Begin your Vedic chart journey with one reflective question every day.',
    isFree: true,
    perks: ['Personal birth profile saved', 'Daily reflective question', 'Access to ritual recommendations'],
  },
  {
    id: 'monthly',
    name: 'Monthly',
    duration: '30 days',
    detail: 'Personalized guidance',
    description: 'Stay close to shifting transits and chart themes across the month.',
    isFree: false,
    perks: ['Expanded daily question limit', 'Saved conversation history', 'Priority ritual curation'],
  },
  {
    id: 'quarterly',
    name: 'Quarterly',
    duration: '3 months',
    detail: 'A little more clarity',
    description: 'Three months of steady reflection tailored to your sidereal chart.',
    isFree: false,
    perks: ['Expanded daily question limit', 'Seasonal transit focus', 'Consultation booking priority'],
  },
  {
    id: 'half-yearly',
    name: 'Half-yearly',
    duration: '6 months',
    detail: 'Stay close to your chart',
    description: 'Half a year of grounded perspective across career, relationships, and growth.',
    isFree: false,
    perks: ['Higher daily question allowance', 'Full archive access', 'Member-only remedy drops'],
  },
  {
    id: 'yearly',
    name: 'Yearly',
    duration: '12 months',
    detail: 'Your year, in perspective',
    description: 'A full solar cycle of reflective Vedic guidance and curated rituals.',
    isFree: false,
    perks: ['Best long-term value', 'Annual overview support', 'Direct consultation discounts'],
  },
];

export const FAQ_ITEMS = [
  {
    question: 'What do I need for my Kundli reading?',
    answer:
      'Your date, time, and place of birth help us map your Vedic chart. If you are unsure of your exact birth time, you can still save your birth details and mark the time as unknown.',
  },
  {
    question: 'Are the remedies personalized?',
    answer:
      'Yes. Your reading offers a starting point for understanding your chart, and our suggested rituals are selected to complement your individual needs.',
  },
  {
    question: 'Can I speak with an astrologer?',
    answer:
      'You can request a private consultation with one of our practitioners. Live booking and payment integration are queued for an upcoming backend phase.',
  },
];
