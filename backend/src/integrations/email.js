// Pluggable Email provider adapter.
// Wire your transactional email provider (e.g., Resend, SES, Postmark, Brevo) here later.
// SECURITY: Never log OTP codes or sensitive birth details.

async function sendOtpEmail({ to, code, ttlMinutes }) {
  const provider = process.env.EMAIL_PROVIDER || 'unconfigured';

  if (provider === 'unconfigured') {
    return {
      delivered: false,
      provider,
      message: `Email provider not configured (OTP expires in ${ttlMinutes} minutes)`,
      devCode: code,
      to,
    };
  }

  throw new Error(`Unsupported EMAIL_PROVIDER "${provider}". Implement adapter in src/integrations/email.js.`);
}

module.exports = { sendOtpEmail };
