const { pool, withTransaction } = require('../../db/pool');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const {
  normalizeEmail,
  normalizePhone,
  normalizeBirthProfileInput,
  formatPublicUser,
  formatBirthProfile,
  formatAddress,
} = require('../../utils/normalize');
const authService = require('../auth/auth.service');
const repo = require('./users.repository');

async function getMe(userId) {
  const [user, birthProfile] = await Promise.all([
    repo.getUserById(pool, userId),
    repo.getBirthProfile(pool, userId),
  ]);
  if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');
  return {
    user: formatPublicUser(user),
    birthProfile: formatBirthProfile(birthProfile),
  };
}

async function updateMe(userId, input) {
  return withTransaction(async (client) => {
    const current = await repo.getUserById(client, userId);
    if (!current) throw notFound('USER_NOT_FOUND', 'User not found.');

    const nextEmail = input.email !== undefined ? normalizeEmail(input.email) : undefined;
    const nextPhone = input.phone !== undefined ? normalizePhone(input.phone) : undefined;

    if (nextEmail !== undefined || nextPhone !== undefined) {
      const conflictUser = await repo.findConflictingUser(client, userId, {
        email: nextEmail ?? null,
        phone: nextPhone ?? null,
      });
      if (conflictUser) {
        if (nextEmail && conflictUser.email && String(conflictUser.email).toLowerCase() === nextEmail) {
          throw conflict('EMAIL_EXISTS', 'This email is already associated with another account.');
        }
        throw conflict('PHONE_EXISTS', 'This phone number is already associated with another account.');
      }
    }

    const updated = await repo.updateUserProfile(client, userId, {
      name: input.name,
      email: nextEmail,
      phone: nextPhone,
      language: input.language,
      rememberDevice: input.rememberDevice,
      resetEmailVerified:
        nextEmail !== undefined &&
        String(current.email || '').toLowerCase() !== nextEmail,
      resetPhoneVerified: nextPhone !== undefined && current.phone !== nextPhone,
    });

    return { user: formatPublicUser(updated) };
  });
}

async function verifyMyEmail(userId, { code } = {}) {
  const user = await repo.getUserById(pool, userId);
  if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');
  if (!user.email) {
    throw badRequest('EMAIL_REQUIRED', 'Add an email address to your profile before verifying.');
  }
  if (user.email_verified_at) {
    return { verified: true, alreadyVerified: true, user: formatPublicUser(user) };
  }

  if (!code) {
    return authService.requestOtp({ email: user.email, purpose: 'verify_email' });
  }

  return authService.verifyOtp({ email: user.email, code, purpose: 'verify_email' });
}

async function getMyBirthProfile(userId) {
  const bp = await repo.getBirthProfile(pool, userId);
  return { birthProfile: formatBirthProfile(bp) };
}

async function saveMyBirthProfile(userId, input) {
  const normalized = normalizeBirthProfileInput(input);
  return withTransaction(async (client) => {
    const user = await repo.getUserById(client, userId);
    if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');

    const saved = await repo.upsertBirthProfile(client, userId, {
      ...normalized,
      fullName: normalized.fullName || user.name || null,
    });

    return { birthProfile: formatBirthProfile(saved) };
  });
}

async function listMyAddresses(userId) {
  const rows = await repo.listAddresses(pool, userId);
  return { addresses: rows.map(formatAddress) };
}

async function addMyAddress(userId, input) {
  return withTransaction(async (client) => {
    const existing = await repo.listAddresses(client, userId);
    const shouldBeDefault = input.isDefault || existing.length === 0;
    if (shouldBeDefault) {
      await repo.clearDefaultAddress(client, userId);
    }

    const row = await repo.createAddress(client, userId, {
      ...input,
      phone: normalizePhone(input.phone),
      isDefault: shouldBeDefault,
    });

    return { address: formatAddress(row) };
  });
}

async function editMyAddress(userId, addressId, input) {
  return withTransaction(async (client) => {
    const existing = await repo.getAddressByIdForUser(client, userId, addressId);
    if (!existing) throw notFound('ADDRESS_NOT_FOUND', 'Address not found.');

    if (input.isDefault === true) {
      await repo.clearDefaultAddress(client, userId);
    }

    const updated = await repo.updateAddress(client, userId, addressId, {
      ...input,
      ...(input.phone !== undefined ? { phone: normalizePhone(input.phone) } : {}),
    });

    return { address: formatAddress(updated) };
  });
}

async function removeMyAddress(userId, addressId) {
  return withTransaction(async (client) => {
    const deleted = await repo.deleteAddress(client, userId, addressId);
    if (!deleted) throw notFound('ADDRESS_NOT_FOUND', 'Address not found.');

    if (deleted.is_default) {
      const remaining = await repo.listAddresses(client, userId);
      if (remaining[0]) {
        await repo.updateAddress(client, userId, remaining[0].id, { isDefault: true });
      }
    }

    return { deleted: true, id: deleted.id };
  });
}

async function getMyDashboard(userId) {
  const [user, birthProfile, counts] = await Promise.all([
    repo.getUserById(pool, userId),
    repo.getBirthProfile(pool, userId),
    repo.getDashboardCounts(pool, userId),
  ]);
  if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');

  return {
    user: formatPublicUser(user),
    birthProfile: formatBirthProfile(birthProfile),
    profileComplete: Boolean(user.name && (user.email || user.phone) && birthProfile),
    summary: {
      addressCount: counts.address_count,
      activeSessionCount: counts.active_session_count,
      referralCount: counts.referral_count,
      referralCode: user.referral_code,
    },
  };
}

module.exports = {
  getMe,
  updateMe,
  verifyMyEmail,
  getMyBirthProfile,
  saveMyBirthProfile,
  listMyAddresses,
  addMyAddress,
  editMyAddress,
  removeMyAddress,
  getMyDashboard,
};
