function normalizeEmail(email) {
  if (!email) return null;
  const trimmed = String(email).trim().toLowerCase();
  return trimmed || null;
}

function normalizePhone(phone) {
  if (!phone) return null;
  const raw = String(phone).trim();
  if (!raw) return null;
  if (!/^(?:\+?91[\s-]?)?[6-9]\d{9}$/.test(raw)) {
    return null;
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return null;
}

function detectIdentifierChannel(identifier) {
  const trimmed = String(identifier || '').trim();
  if (trimmed.includes('@')) {
    return { channel: 'email', value: normalizeEmail(trimmed) };
  }
  return { channel: 'phone', value: normalizePhone(trimmed) };
}

function normalizeReferralCode(code) {
  if (!code) return null;
  const trimmed = String(code).trim().toUpperCase();
  return trimmed || null;
}

function normalizeBirthProfileInput(input) {
  if (!input) return null;
  const dob = input.dob || input.birthDate;
  const place = input.place || null;
  const timezone = input.timezone || input.timeZone || place?.timeZone || place?.timezone;
  const latitude = input.latitude ?? place?.latitude;
  const longitude = input.longitude ?? place?.longitude;
  const placeName =
    input.placeName ||
    input.place_name ||
    (place ? [place.name, place.admin1, place.country].filter(Boolean).join(', ') : null);

  return {
    fullName: input.fullName ?? input.name ?? null,
    dob,
    birthTime: input.birthTime || input.birth_time || null,
    gender: input.gender || null,
    placeId: input.placeId ?? input.place_id ?? (place?.id != null ? String(place.id) : null),
    placeName,
    admin1: input.admin1 ?? place?.admin1 ?? null,
    country: input.country ?? place?.country ?? null,
    latitude: latitude != null ? Number(latitude) : null,
    longitude: longitude != null ? Number(longitude) : null,
    timezone,
    rememberOnDevice: Boolean(input.rememberOnDevice ?? input.remember_on_device ?? false),
  };
}

function formatPublicUser(row) {
  if (!row) return null;
  const tokenBalance = Number(row.token_balance ?? 0);
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    phoneVerified: Boolean(row.phone_verified_at),
    emailVerified: Boolean(row.email_verified_at),
    phoneVerifiedAt: row.phone_verified_at,
    emailVerifiedAt: row.email_verified_at,
    role: row.role,
    status: row.status,
    language: row.language || 'en',
    paidQuestionCredits: Number(row.paid_question_credits ?? 0),
    paidKundliCredits: Number(row.paid_kundli_credits ?? 0),
    tokenBalance,
    coinBalance: Number((tokenBalance / 100).toFixed(2)),
    referralCode: row.referral_code,
    referredBy: row.referred_by,
    rememberDevice: row.remember_device,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatBirthProfile(row) {
  if (!row) return null;
  const dob = formatDateOnly(row.dob);
  return {
    fullName: row.full_name,
    dob,
    birthDate: dob,
    birthTime: row.birth_time ? String(row.birth_time).slice(0, 5) : null,
    gender: row.gender || null,
    placeId: row.place_id,
    placeName: row.place_name,
    admin1: row.admin1,
    country: row.country,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    timezone: row.timezone,
    timeZone: row.timezone,
    rememberOnDevice: row.remember_on_device,
    updatedAt: row.updated_at,
  };
}

function formatAddress(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

module.exports = {
  normalizeEmail,
  normalizePhone,
  detectIdentifierChannel,
  normalizeReferralCode,
  normalizeBirthProfileInput,
  formatPublicUser,
  formatBirthProfile,
  formatAddress,
};
