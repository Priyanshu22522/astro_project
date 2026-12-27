const { sendSuccess, sendCreated } = require('../../utils/response');
const usersService = require('./users.service');

async function getMe(req, res, next) {
  try {
    return sendSuccess(res, await usersService.getMe(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    return sendSuccess(res, await usersService.updateMe(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

async function verifyEmail(req, res, next) {
  try {
    return sendSuccess(res, await usersService.verifyMyEmail(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

async function getBirthProfile(req, res, next) {
  try {
    return sendSuccess(res, await usersService.getMyBirthProfile(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function putBirthProfile(req, res, next) {
  try {
    return sendSuccess(res, await usersService.saveMyBirthProfile(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

async function listAddresses(req, res, next) {
  try {
    return sendSuccess(res, await usersService.listMyAddresses(req.user.id));
  } catch (err) {
    return next(err);
  }
}

async function createAddress(req, res, next) {
  try {
    return sendCreated(res, await usersService.addMyAddress(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

async function updateAddress(req, res, next) {
  try {
    return sendSuccess(res, await usersService.editMyAddress(req.user.id, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

async function deleteAddress(req, res, next) {
  try {
    return sendSuccess(res, await usersService.removeMyAddress(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

async function getDashboard(req, res, next) {
  try {
    return sendSuccess(res, await usersService.getMyDashboard(req.user.id));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMe,
  updateMe,
  verifyEmail,
  getBirthProfile,
  putBirthProfile,
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  getDashboard,
};
