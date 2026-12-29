// Pluggable SMS provider adapter (MSG91 implemented).
// SECURITY: Never log OTP codes, API keys, or full phone numbers.

const { env } = require('../config/env');

function toMsg91Mobile(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function sendWithMsg91({ to, code, ttlMinutes }) {
  if (!env.MSG91_AUTH_KEY) {
    const err = new Error('MSG91_AUTH_KEY is not configured.');
    err.status = 502;
    err.code = 'SMS_NOT_CONFIGURED';
    throw err;
  }

  if (!env.MSG91_TEMPLATE_ID) {
    if (env.isProd) {
      const err = new Error('MSG91_TEMPLATE_ID is required to send SMS OTPs in production.');
      err.status = 502;
      err.code = 'SMS_NOT_CONFIGURED';
      throw err;
    }
    return {
      delivered: false,
      provider: 'msg91-missing-template',
      message: 'MSG91_TEMPLATE_ID is not set yet (required by MSG91 OTP API).',
      devCode: code,
      to,
    };
  }

  const mobile = toMsg91Mobile(to);
  const payload = {
    template_id: env.MSG91_TEMPLATE_ID,
    mobile,
    otp: code,
    otp_expiry: ttlMinutes,
  };
  if (env.MSG91_SENDER_ID) {
    payload.sender = env.MSG91_SENDER_ID;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: env.MSG91_AUTH_KEY,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || data?.type === 'error') {
      const err = new Error(data?.message || `SMS provider returned HTTP ${res.status}`);
      err.status = 502;
      err.code = 'SMS_PROVIDER_ERROR';
      throw err;
    }

    return {
      delivered: true,
      provider: 'msg91',
      messageId: data?.request_id || null,
      devCode: code,
      to,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('SMS provider timed out. Please try again.');
      timeoutErr.status = 502;
      timeoutErr.code = 'SMS_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendOtpSms({ to, code, ttlMinutes }) {
  const provider = (
    env.SMS_PROVIDER ||
    process.env.SMS_PROVIDER ||
    (env.MSG91_AUTH_KEY ? 'msg91' : 'unconfigured')
  )
    .trim()
    .toLowerCase();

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

  if (provider === 'msg91') {
    return sendWithMsg91({ to, code, ttlMinutes });
  }

  throw new Error(`Unsupported SMS_PROVIDER "${provider}". Implement adapter in src/integrations/sms.js.`);
}

module.exports = { sendOtpSms };
