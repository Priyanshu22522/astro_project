// Live birthplace geocoding using Open-Meteo Geocoding API (real coordinates & IANA timezone, no API key required).
// This keeps birthplace autocomplete genuinely functional before a backend /api/v1/places proxy is added in Phase 2.

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

export async function searchBirthPlaces(query, signal) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) return [];

  const url = new URL(GEOCODING_URL);
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    throw new Error('Birthplace search is temporarily unavailable.');
  }

  const data = await response.json();
  const results = Array.isArray(data.results) ? data.results : [];

  return results.map((place) => ({
    id: String(place.id),
    name: place.name,
    admin1: place.admin1 || null,
    country: place.country || null,
    latitude: Number(place.latitude),
    longitude: Number(place.longitude),
    timeZone: place.timezone || 'Asia/Kolkata',
    displayName: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
  }));
}
