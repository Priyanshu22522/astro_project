// Pluggable Astrology / Ephemeris provider adapter.
// Supports:
//   1. Custom external API when ASTRO_API_URL & ASTRO_API_KEY are configured (and ASTRO_PROVIDER !== 'vedastro')
//   2. VedAstro REST API (default: https://vedastro.zaishi.net/api — real Swiss Ephemeris, no key required)
//   3. Clearly labeled Sample chart fallback if explicitly set to 'sample' or if upstream is unreachable.

const { env } = require('../config/env');

const VEDASTRO_DEFAULT_URL = 'https://vedastro.zaishi.net/api';
const VEDASTRO_PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];

function getTimezoneOffsetString(dob, timeStr, timeZone) {
  const tz = timeZone || 'Asia/Kolkata';
  try {
    const [y, m, d] = String(dob).split('-').map(Number);
    const [hh, mm] = String(timeStr || '12:00').slice(0, 5).split(':').map(Number);
    const probe = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 12, mm || 0, 0));
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(probe);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+05:30';
    if (raw === 'GMT' || raw === 'UTC') return '+00:00';
    const match = raw.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return '+05:30';
    const sign = match[1];
    const hours = match[2].padStart(2, '0');
    const mins = (match[3] || '00').padStart(2, '0');
    return `${sign}${hours}:${mins}`;
  } catch {
    return '+05:30';
  }
}

function formatVedAstroLocation(place) {
  // Use the city name before the first comma so VedAstro's geocoder resolves cleanly.
  const city = String(place || 'New Delhi')
    .split(',')[0]
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim();
  return encodeURIComponent(city || 'New Delhi');
}

function formatVedAstroDate(dob) {
  const [y, m, d] = String(dob).split('-');
  return `${d}/${m}/${y}`;
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function buildSampleChart({ personName, dob, time, place, latitude, longitude, timezone, reason }) {
  return {
    provider: 'sample',
    isSample: true,
    rashi: 'Sample Rashi',
    nakshatra: 'Sample Nakshatra',
    chart: {
      system: reason || 'Sample placeholder (connect a Vedic ephemeris provider for real calculations)',
      input: {
        personName,
        dob,
        birthTime: time || 'Unknown',
        place,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        timezone: timezone || null,
      },
      ascendant: time ? 'Pending real ephemeris' : 'Unknown (birth time not provided)',
      note: time
        ? 'Real planetary placements will appear once the astrology API responds.'
        : 'Birth time was not provided. Ascendant (Lagna) and house cusps may be unreliable.',
    },
  };
}

async function generateWithVedAstro({ personName, dob, time, place, latitude, longitude, timezone }) {
  const baseUrl = (env.ASTRO_API_URL || VEDASTRO_DEFAULT_URL).replace(/\/+$/, '');
  const timePart = time ? String(time).slice(0, 5) : '12:00';
  const datePart = formatVedAstroDate(dob);
  const offset = getTimezoneOffsetString(dob, timePart, timezone);
  const locationPart = formatVedAstroLocation(place);
  const headers = env.ASTRO_API_KEY ? { 'x-api-key': env.ASTRO_API_KEY } : {};

  const timePath = `Location/${locationPart}/Time/${timePart}/${datePart}/${offset}`;

  const [house1Json, ...planetJsons] = await Promise.all([
    fetchJsonWithTimeout(`${baseUrl}/Calculate/AllHouseData/HouseName/House1/${timePath}`, headers),
    ...VEDASTRO_PLANETS.map((planet) =>
      fetchJsonWithTimeout(
        `${baseUrl}/Calculate/AllPlanetData/PlanetName/${planet}/${timePath}`,
        headers
      ).catch(() => null)
    ),
  ]);

  const house1 = house1Json?.Payload?.AllHouseData || null;
  const lagnaSign = house1?.HouseRasiSign?.Name || null;
  const lagnaDegree = house1?.HouseRasiSign?.DegreesIn?.DegreeMinuteSecond || null;

  const planets = [];
  let moonRashi = null;
  let moonNakshatra = null;
  let sunSign = null;

  VEDASTRO_PLANETS.forEach((planetName, idx) => {
    const pData = planetJsons[idx]?.Payload?.AllPlanetData;
    if (!pData) return;

    const sign = pData.PlanetRasiD1Sign?.Name || null;
    const degree = pData.PlanetRasiD1Sign?.DegreesIn?.DegreeMinuteSecond || null;
    const nakshatra = pData.PlanetConstellation || null;
    const house = pData.HousePlanetOccupiesBasedOnSign || null;
    const retrograde = String(pData.IsPlanetRetrograde || '').toLowerCase() === 'true';
    const dignity = pData.PlanetDignity || null;

    if (planetName === 'Moon') {
      moonRashi = sign;
      moonNakshatra = nakshatra;
    }
    if (planetName === 'Sun') {
      sunSign = sign;
    }

    planets.push({
      name: planetName,
      sign,
      degree,
      nakshatra,
      house,
      retrograde,
      dignity,
    });
  });

  if (!moonRashi && planets.length === 0) {
    throw new Error('VedAstro returned empty planetary data');
  }

  return {
    provider: 'vedastro',
    isSample: false,
    rashi: moonRashi || null,
    nakshatra: moonNakshatra || null,
    chart: {
      system: 'VedAstro (Swiss Ephemeris · Sidereal Vedic)',
      input: {
        personName,
        dob,
        birthTime: time || 'Unknown (used 12:00 local noon for Moon/planets)',
        place,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        timezone: timezone || 'Asia/Kolkata',
        utcOffset: offset,
      },
      ascendant: time
        ? { sign: lagnaSign, degree: lagnaDegree, nakshatra: house1?.HouseConstellation || null }
        : 'Unknown (birth time not provided)',
      sunSign,
      moonSign: moonRashi,
      nakshatra: moonNakshatra,
      planets,
      note: time
        ? null
        : 'Birth time was not provided. Planetary signs are approximate; Ascendant (Lagna) and house placements require an accurate birth time.',
    },
  };
}

async function generateKundliChart(input) {
  const provider = String(env.ASTRO_PROVIDER || 'vedastro').trim().toLowerCase();

  // Custom generic external provider when explicitly configured with key & not vedastro
  if (provider !== 'vedastro' && provider !== 'sample' && env.ASTRO_API_URL && env.ASTRO_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(env.ASTRO_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ASTRO_API_KEY}`,
        },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = new Error(`Astrology provider returned HTTP ${res.status}`);
        err.status = 502;
        err.code = 'ASTRO_PROVIDER_ERROR';
        throw err;
      }
      const data = await res.json();
      return {
        provider: data.provider || 'external-astro-api',
        isSample: false,
        rashi: data.rashi || null,
        nakshatra: data.nakshatra || null,
        chart: data.chart || data,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (provider === 'sample') {
    return buildSampleChart(input);
  }

  // Default: VedAstro real Swiss Ephemeris API
  try {
    return await generateWithVedAstro(input);
  } catch (err) {
    // Graceful fallback so Kundli creation doesn't hard-fail if VedAstro is temporarily down
    return buildSampleChart({
      ...input,
      reason: `VedAstro temporarily unavailable (${err.message}). Showing placeholder until retry.`,
    });
  }
}

module.exports = { generateKundliChart, getTimezoneOffsetString };
