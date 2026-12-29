// Pluggable WhatsApp notification adapter (wire Meta Cloud API / Gupshup / Twilio later).
async function sendWhatsAppMessage({ to, template, variables = {} }) {
  if (!process.env.WHATSAPP_API_KEY) {
    return { delivered: false, provider: 'unconfigured', to, template, variables };
  }
  throw new Error('WhatsApp provider adapter not implemented yet.');
}

module.exports = { sendWhatsAppMessage };
