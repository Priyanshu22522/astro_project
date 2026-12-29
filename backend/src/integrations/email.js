// Pluggable Email provider adapter (Resend implemented).
// SECURITY: Never log OTP codes, API keys, or sensitive birth details.

const { env } = require('../config/env');

async function sendWithResend({ to, code, ttlMinutes }) {
  if (!env.RESEND_API_KEY) {
    const err = new Error('RESEND_API_KEY is not configured.');
    err.status = 502;
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'Nakshatra Aura <onboarding@resend.dev>',
        to: [to],
        subject: 'Your Nakshatra Aura verification code',
        text: `Your Nakshatra Aura OTP is ${code}. It expires in ${ttlMinutes} minutes. Do not share this code with anyone.`,
        html: `<div style="font-family: sans-serif; line-height: 1.5; color: #1f2937;">
  <h2 style="margin: 0 0 12px;">Nakshatra Aura</h2>
  <p style="margin: 0 0 12px;">Your verification code is:</p>
  <p style="font-size: 28px; font-weight: 700; letter-spacing: 4px; margin: 0 0 16px;">${code}</p>
  <p style="margin: 0; color: #4b5563;">This code expires in ${ttlMinutes} minutes. If you did not request it, you can safely ignore this email.</p>
</div>`,
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(data?.message || `Email provider returned HTTP ${res.status}`);
      err.status = 502;
      err.code = 'EMAIL_PROVIDER_ERROR';
      throw err;
    }

    return {
      delivered: true,
      provider: 'resend',
      messageId: data?.id || null,
      devCode: code,
      to,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Email provider timed out. Please try again.');
      timeoutErr.status = 502;
      timeoutErr.code = 'EMAIL_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendOtpEmail({ to, code, ttlMinutes }) {
  const provider = (
    env.EMAIL_PROVIDER ||
    process.env.EMAIL_PROVIDER ||
    (env.RESEND_API_KEY ? 'resend' : 'unconfigured')
  )
    .trim()
    .toLowerCase();

  if (provider === 'unconfigured') {
    return {
      delivered: false,
      provider,
      message: `Email provider not configured (OTP expires in ${ttlMinutes} minutes)`,
      devCode: code,
      to,
    };
  }

  if (provider === 'resend') {
    return sendWithResend({ to, code, ttlMinutes });
  }

  throw new Error(`Unsupported EMAIL_PROVIDER "${provider}". Implement adapter in src/integrations/email.js.`);
}

module.exports = { sendOtpEmail };
