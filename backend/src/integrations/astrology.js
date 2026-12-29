// Pluggable Astrology / Ephemeris provider adapter.
// When ASTRO_API_URL & ASTRO_API_KEY are configured, wire your Vedic ephemeris provider here.
// Until then, this returns a clearly labeled Sample chart (`isSample: true`) matching the Integration Guide.

const { env } = require('../config/env');

async function generateKundliChart({ personName, dob, time, place, latitude, longitude, timezone }) {
  if (env.ASTRO_API_URL && env.ASTRO_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(env.ASTRO_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ASTRO_API_KEY}`,
        },
        body: JSON.stringify({ personName, dob, time, place, latitude, longitude, timezone }),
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

  // Clearly labeled placeholder chart when no external astrology engine is configured.
  // Never presents invented planetary degrees as verified calculations.
  return {
    provider: 'sample',
    isSample: true,
    rashi: 'Sample Rashi',
    nakshatra: 'Sample Nakshatra',
    chart: {
      system: 'Sample placeholder (connect ASTRO_API_URL & ASTRO_API_KEY for real sidereal ephemeris)',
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
        ? 'Real planetary placements will appear once an astrology API is configured.'
        : 'Birth time was not provided. Ascendant (Lagna) and house cusps may be unreliable.',
    },
  };
}

module.exports = { generateKundliChart };
