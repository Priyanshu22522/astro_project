function sendSuccess(res, data = {}, meta = undefined, status = 200) {
  const payload = { success: true, data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(status).json(payload);
}

function sendCreated(res, data = {}, meta = undefined) {
  return sendSuccess(res, data, meta, 201);
}

module.exports = { sendSuccess, sendCreated };
