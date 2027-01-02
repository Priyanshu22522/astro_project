const { sendSuccess, sendCreated } = require('../../utils/response');
const chatService = require('./chat.service');

async function getUsage(req, res, next) {
  try {
    return sendSuccess(res, await chatService.getUsage(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function getUsageHistory(req, res, next) {
  try {
    return sendSuccess(res, await chatService.getUsageHistory(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function listKundlis(req, res, next) {
  try {
    return sendSuccess(res, await chatService.listKundlis(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function createKundli(req, res, next) {
  try {
    const result = await chatService.createOrReuseKundli(req.user.id, req.body);
    return result.reused
      ? sendSuccess(res, result)
      : sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

async function getChatHistory(req, res, next) {
  try {
    return sendSuccess(res, await chatService.getChatHistory(req.user.id, req.params.kundliId));
  } catch (err) {
    return next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    return sendSuccess(res, await chatService.sendChatMessage(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getUsage,
  getUsageHistory,
  listKundlis,
  createKundli,
  getChatHistory,
  sendMessage,
};
