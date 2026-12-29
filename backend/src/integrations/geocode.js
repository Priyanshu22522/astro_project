// Real Geocoding adapter using Open-Meteo Geocoding API (no key required).
const { env } = require('../config/env');

async function searchPlaces(query) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) return [];

  const url = new URL(env.GEOCODE_API_URL);
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      const err = new Error('Geocoding provider failed');
      err.status = 502;
      err.code = 'GEOCODE_ERROR';
      throw err;
    }
    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    return results.map((p) => ({
      id: String(p.id),
      name: p.name,
      admin1: p.admin1 || null,
      country: p.country || null,
      latitude: Number(p.latitude),
      longitude: Number(p.longitude),
      timezone: p.timezone || 'Asia/Kolkata',
      placeName: [p.name, p.admin1, p.country].filter(Boolean).join(', '),
    }));
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { searchPlaces };
