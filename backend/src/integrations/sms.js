// Pluggable SMS provider adapter.
// Wire your DLT-registered Indian SMS provider (e.g., MSG91, Twilio, Gupshup) here later.
// SECURITY: Never log OTP codes or full phone numbers.

async function sendOtpSms({ to, code, ttlMinutes }) {
  const provider = process.env.SMS_PROVIDER || 'unconfigured';

  if (provider === 'unconfigured') {
    return {
      delivered: false,
      provider,
      message: `SMS provider not configured (OTP expires in ${ttlMinutes} minutes)`,
      // Only callers in non-production with ENABLE_DEV_OTP_RESPONSE=true may surface this.
      devCode: code,
      to,
    };
  }

  throw new Error(`Unsupported SMS_PROVIDER "${provider}". Implement adapter in src/integrations/sms.js.`);
}

module.exports = { sendOtpSms };
