// Pluggable AI Astrology Companion adapter.
// Priority:
//   1. Google Gemini API (GEMINI_API_KEY + GEMINI_MODEL, default: gemini-2.5-flash)
//   2. OpenAI Chat Completions API (OPENAI_API_KEY + OPENAI_MODEL)
//   3. Clearly labeled [Test reply] fallback when neither key is set.
// SECURITY: Never send user's email, phone, or password to the AI provider. Never log message contents or API keys.

const { env } = require('../config/env');

const LANGUAGE_INSTRUCTIONS = {
  en: 'Respond in clear, calm English.',
  hi: 'Respond strictly in natural, respectful Hindi (हिन्दी) using Devanagari script.',
  sa: 'Respond strictly in graceful, clear, simple Sanskrit (संस्कृतम्) using Devanagari script.',
  bn: 'Respond strictly in natural, respectful Bengali (বাংলা) using Bengali script.',
  mr: 'Respond strictly in natural, respectful Marathi (मराठी) using Devanagari script.',
  te: 'Respond strictly in natural, respectful Telugu (తెలుగు) using Telugu script.',
  ta: 'Respond strictly in natural, respectful Tamil (தமிழ்) using Tamil script.',
  gu: 'Respond strictly in natural, respectful Gujarati (ગુજરાતી) using Gujarati script.',
  ur: 'Respond strictly in natural, respectful Urdu (اردو) using Urdu script.',
  kn: 'Respond strictly in natural, respectful Kannada (ಕನ್ನಡ) using Kannada script.',
  or: 'Respond strictly in natural, respectful Odia (ଓଡ଼ିଆ) using Odia script.',
  ml: 'Respond strictly in natural, respectful Malayalam (മലയാളം) using Malayalam script.',
  pa: 'Respond strictly in natural, respectful Punjabi (ਪੰਜਾਬੀ) using Gurmukhi script.',
};

function buildSystemPrompt(kundli, language = 'en') {
  const chart = kundli.chart_json || kundli.chart || null;
  const ascendant =
    chart?.ascendant && typeof chart.ascendant === 'object'
      ? `${chart.ascendant.sign || 'Unknown'} (${chart.ascendant.degree || ''})`
      : chart?.ascendant || null;
  const planetSummary =
    !kundli.is_sample && Array.isArray(chart?.planets) && chart.planets.length > 0
      ? chart.planets
          .map(
            (p) =>
              `${p.name}: ${p.sign || '?'}${p.house ? ` (${p.house})` : ''}${p.nakshatra ? ` · ${p.nakshatra}` : ''}${p.retrograde ? ' [R]' : ''}`
          )
          .join('; ')
      : null;

  const birthSummary = [
    `DOB: ${kundli.dob}`,
    `Birth time: ${kundli.birth_time ? String(kundli.birth_time).slice(0, 5) : 'Unknown'}`,
    `Place: ${kundli.place}`,
    ascendant ? `Lagna/Ascendant: ${ascendant}` : null,
    kundli.rashi ? `Rashi (Moon sign): ${kundli.rashi}` : null,
    kundli.nakshatra ? `Nakshatra: ${kundli.nakshatra}` : null,
    planetSummary ? `Planets: ${planetSummary}` : null,
    kundli.is_sample
      ? 'Important: Planetary positions have NOT been computed by an ephemeris API yet (this chart uses sample placeholders). Do NOT invent specific planetary degrees, dashas, or transits.'
      : null,
  ]
    .filter(Boolean)
    .join(' | ');

  return [
    'You are Nakshatra Aura, a calm, thoughtful, reflective Vedic astrology companion.',
    'Rules:',
    "1. Answer only astrology and personal-reflection questions related to the user's supplied birth context.",
    '2. Rely strictly on the supplied chart data; never invent planetary positions, signs, or degrees.',
    '3. Do not give guaranteed predictions, fear-based statements, or pressure the user to buy remedies.',
    '4. Never give medical, legal, or financial advice.',
    '5. Keep answers warm, grounded, concise (2–4 short paragraphs), and respectful.',
    `6. ${LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en}`,
    `Supplied birth context: ${birthSummary}`,
  ].join('\n');
}

async function callGemini({ kundli, history, message, language = 'en' }) {
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const contents = [
    ...history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    let res;
    let errBody;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemPrompt(kundli, language) }],
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 600,
          },
        }),
        signal: controller.signal,
      });

      if (res.ok) break;
      errBody = await res.json().catch(() => null);
      if (attempt === 0 && (res.status === 429 || res.status === 503 || res.status === 500)) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      break;
    }

    if (!res.ok) {
      const errMsg = errBody?.error?.message || `Gemini API returned HTTP ${res.status}`;
      const err = new Error(`AI assistant failed: ${errMsg}`);
      err.status = 502;
      err.code = 'AI_PROVIDER_ERROR';
      throw err;
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts
      .map((p) => p?.text || '')
      .join('')
      .trim();

    if (!reply) {
      const err = new Error('AI assistant returned an empty response. Please try again.');
      err.status = 502;
      err.code = 'AI_EMPTY_RESPONSE';
      throw err;
    }

    return {
      reply,
      provider: model,
      tokensUsed: data?.usageMetadata?.totalTokenCount ?? null,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(
        'AI assistant timed out. Your question quota was not deducted — please retry.'
      );
      timeoutErr.status = 502;
      timeoutErr.code = 'AI_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI({ kundli, history, message, language = 'en' }) {
  const messages = [
    { role: 'system', content: buildSystemPrompt(kundli, language) },
    ...history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: message },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        messages,
        max_tokens: 500,
        temperature: 0.7,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = new Error('AI assistant could not generate a response right now. Please try again.');
      err.status = 502;
      err.code = 'AI_PROVIDER_ERROR';
      throw err;
    }

    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      const err = new Error('AI assistant returned an empty response. Please try again.');
      err.status = 502;
      err.code = 'AI_EMPTY_RESPONSE';
      throw err;
    }

    return {
      reply,
      provider: env.OPENAI_MODEL,
      tokensUsed: data?.usage?.total_tokens ?? null,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(
        'AI assistant timed out. Your question quota was not deducted — please retry.'
      );
      timeoutErr.status = 502;
      timeoutErr.code = 'AI_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function generateAstrologyReply({ kundli, history, message, language = 'en' }) {
  if (env.GEMINI_API_KEY) {
    return callGemini({ kundli, history, message, language });
  }
  if (env.OPENAI_API_KEY) {
    return callOpenAI({ kundli, history, message, language });
  }

  const sampleNotice = kundli.is_sample
    ? ' (Note: Sample chart is active — connect ASTRO_API_URL & ASTRO_API_KEY for real planetary placements.)'
    : '';
  return {
    reply:
      `[Test reply] Thank you for your reflection about "${message.slice(0, 120)}${message.length > 120 ? '…' : ''}". ` +
      `This chat is connected end-to-end with Neon PostgreSQL for birth profile ${kundli.person_name} (${kundli.dob}, ${kundli.place}). ` +
      `Add GEMINI_API_KEY or OPENAI_API_KEY to backend/.env to enable live AI responses.${sampleNotice}`,
    provider: 'test-fallback',
    tokensUsed: null,
  };
}

module.exports = { generateAstrologyReply, buildSystemPrompt };
