// Pluggable S3-compatible object storage adapter for product image uploads & exports.
async function getUploadUrl({ key, contentType }) {
  if (!process.env.STORAGE_BUCKET) {
    return { configured: false, provider: 'unconfigured', key, contentType };
  }
  throw new Error('Object storage adapter not implemented yet.');
}

module.exports = { getUploadUrl };
