const crypto = require('crypto');
const { env } = require('../../config/env');
const { pool, withTransaction } = require('../../db/pool');
const { AppError, notFound } = require('../../utils/errors');
const { generateKundliChart } = require('../../integrations/astrology');
const { generateAstrologyReply } = require('../../integrations/ai');
const repo = require('./chat.repository');

const PLANS = [
  { id: 'monthly', name: 'Monthly', duration: '30 days', detail: 'Unlimited Kundlis & questions' },
  { id: 'quarterly', name: 'Quarterly', duration: '3 months', detail: 'A little more clarity' },
  { id: 'half-yearly', name: 'Half-yearly', duration: '6 months', detail: 'Stay close to your chart' },
  { id: 'yearly', name: 'Yearly', duration: '12 months', detail: 'Your year, in perspective' },
];

function isPremiumActive(premiumUntil) {
  return Boolean(premiumUntil && new Date(premiumUntil).getTime() > Date.now());
}

function formatKundli(row) {
  if (!row) return null;
  return {
    id: row.id,
    personName: row.person_name,
    dob: typeof row.dob === 'string' ? row.dob.slice(0, 10) : row.dob,
    time: row.birth_time ? String(row.birth_time).slice(0, 5) : null,
    gender: row.gender || null,
    place: row.place,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    timezone: row.timezone,
    rashi: row.rashi,
    nakshatra: row.nakshatra,
    chart: row.chart,
    provider: row.provider,
    isSample: Boolean(row.is_sample),
    messageCount: row.message_count ?? undefined,
    createdAt: row.created_at,
  };
}

function formatMessage(row) {
  if (!row) return null;
  return {
    id: row.id,
    kundliId: row.kundli_id,
    role: row.role,
    content: row.content,
    clientMessageId: row.client_message_id || undefined,
    provider: row.provider || undefined,
    paidSource: row.paid_source || undefined,
    createdAt: row.created_at,
  };
}

function computeInputHash({ personName, dob, time, place, providerKey }) {
  const canonical = [
    personName.trim().toLowerCase(),
    dob,
    time || 'unknown',
    place.trim().toLowerCase(),
    providerKey,
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function computeUsage(db, userId, userRow) {
  const premiumUntil = typeof userRow === 'object' ? userRow?.premium_until : userRow;
  const paidQuestionCredits = Number(typeof userRow === 'object' ? userRow?.paid_question_credits ?? 0 : 0);
  const paidKundliCredits = Number(typeof userRow === 'object' ? userRow?.paid_kundli_credits ?? 0 : 0);
  const tokenBalance = Number(typeof userRow === 'object' ? userRow?.token_balance ?? 0 : 0);
  const premium = isPremiumActive(premiumUntil);
  const [kundlisUsed, freeQuestionsUsed, totalQuestionsUsed] = await Promise.all([
    repo.countUserKundlis(db, userId),
    repo.countUserQuestions(db, userId),
    repo.countTotalUserQuestions(db, userId),
  ]);

  return {
    premium,
    premiumUntil: premiumUntil || null,
    kundlisUsed,
    questionsUsed: totalQuestionsUsed,
    freeQuestionsUsed,
    paidQuestionCredits,
    paidKundliCredits,
    tokenBalance,
    coinBalance: Number((tokenBalance / env.TOKENS_PER_COIN).toFixed(2)),
    kundliLeft: premium ? null : Math.max(0, env.FREE_KUNDLI_LIMIT - kundlisUsed),
    questionsLeft: premium ? null : Math.max(0, env.FREE_QUESTION_LIMIT - freeQuestionsUsed),
    extraQuestionPricePaise: env.EXTRA_QUESTION_PRICE_PAISE,
    extraKundliPricePaise: env.EXTRA_KUNDLI_PRICE_PAISE,
    freeLimits: {
      kundlis: env.FREE_KUNDLI_LIMIT,
      questions: env.FREE_QUESTION_LIMIT,
    },
    plans: PLANS,
  };
}

async function getUsage(userId) {
  const user = await repo.getUserPremiumStatus(pool, userId);
  if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');
  return computeUsage(pool, userId, user);
}

async function getUsageHistory(userId) {
  const [questions, kundlis] = await Promise.all([
    repo.listQuestionUsageHistory(pool, userId, 50),
    repo.listUserKundlis(pool, userId),
  ]);
  return {
    questions: questions.map((q) => ({
      id: q.id,
      kundliId: q.kundli_id,
      personName: q.person_name,
      content: q.content,
      paidSource: q.paid_source,
      createdAt: q.created_at,
    })),
    kundlis: kundlis.map(formatKundli),
  };
}

async function listKundlis(userId) {
  const rows = await repo.listUserKundlis(pool, userId);
  return { kundlis: rows.map(formatKundli) };
}

async function createOrReuseKundli(userId, input) {
  const providerKey = env.ASTRO_API_URL && env.ASTRO_API_KEY ? 'external' : 'sample';
  const inputHash = computeInputHash({ ...input, providerKey });

  // Fast-path reuse check outside transaction
  const existing = await repo.findKundliByHash(pool, userId, inputHash);
  if (existing) {
    return { kundli: formatKundli(existing), reused: true };
  }

  // Reserve quota under row lock before calling astrology provider
  const quotaCheck = await withTransaction(async (client) => {
    const user = await repo.getUserForQuotaLock(client, userId);
    if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');

    const dup = await repo.findKundliByHash(client, userId, inputHash);
    if (dup) {
      return { reused: true, kundli: dup };
    }

    const premium = isPremiumActive(user.premium_until);
    if (!premium) {
      const used = await repo.countUserKundlis(client, userId);
      if (used >= env.FREE_KUNDLI_LIMIT && Number(user.paid_kundli_credits || 0) <= 0) {
        throw new AppError(
          402,
          'KUNDLI_LIMIT_REACHED',
          `Free limit reached (${env.FREE_KUNDLI_LIMIT} Kundli). Purchase an extra Kundli for ₹${(env.EXTRA_KUNDLI_PRICE_PAISE / 100).toFixed(0)} or upgrade to a plan.`
        );
      }
    }

    return { reused: false };
  });

  if (quotaCheck.reused) {
    return { kundli: formatKundli(quotaCheck.kundli), reused: true };
  }

  // Call external astrology provider outside DB transaction
  const generated = await generateKundliChart(input);

  // Persist inside a transaction re-checking the limit cleanly for race safety
  const saved = await withTransaction(async (client) => {
    const user = await repo.getUserForQuotaLock(client, userId);
    const dup = await repo.findKundliByHash(client, userId, inputHash);
    if (dup) {
      return { reused: true, kundli: dup };
    }

    if (!isPremiumActive(user.premium_until)) {
      const used = await repo.countUserKundlis(client, userId);
      if (used >= env.FREE_KUNDLI_LIMIT) {
        const decremented = await repo.decrementPaidKundliCredit(client, userId);
        if (!decremented) {
          throw new AppError(
            402,
            'KUNDLI_LIMIT_REACHED',
            `Free limit reached (${env.FREE_KUNDLI_LIMIT} Kundli). Purchase an extra Kundli for ₹${(env.EXTRA_KUNDLI_PRICE_PAISE / 100).toFixed(0)} or upgrade to a plan.`
          );
        }
      }
    }

    const row = await repo.createKundli(client, {
      userId,
      personName: input.personName,
      dob: input.dob,
      time: input.time,
      gender: input.gender || null,
      place: input.place,
      latitude: input.latitude,
      longitude: input.longitude,
      timezone: input.timezone,
      inputHash,
      rashi: generated.rashi,
      nakshatra: generated.nakshatra,
      chart: generated.chart,
      provider: generated.provider,
      isSample: generated.isSample,
    });
    return { reused: false, kundli: row };
  });

  return { kundli: formatKundli(saved.kundli), reused: saved.reused };
}

async function getChatHistory(userId, kundliId) {
  const kundli = await repo.findKundliByIdForUser(pool, userId, kundliId);
  if (!kundli) {
    throw notFound('KUNDLI_NOT_FOUND', 'Kundli not found.');
  }

  const messages = await repo.listRecentMessages(pool, kundliId);
  return {
    kundli: formatKundli(kundli),
    messages: messages.map(formatMessage),
  };
}

async function sendChatMessage(userId, { kundliId, message, language = 'en', clientMessageId = null }) {
  // 1. Validate ownership + reserve question slot race-safely inside transaction
  const reserved = await withTransaction(async (client) => {
    const kundli = await repo.findKundliByIdForUser(client, userId, kundliId);
    if (!kundli) {
      throw notFound('KUNDLI_NOT_FOUND', 'Kundli not found.');
    }

    const user = await repo.getUserForQuotaLock(client, userId);
    if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');

    // Idempotency: return earlier reply if clientMessageId was already processed
    if (clientMessageId) {
      const existingMsg = await repo.findMessageByClientId(client, kundliId, clientMessageId);
      if (existingMsg) {
        const existingReply = await repo.findAssistantReplyAfter(
          client,
          kundliId,
          existingMsg.created_at
        );
        const usage = await computeUsage(client, userId, user);
        return {
          duplicate: true,
          kundli,
          userMessage: existingMsg,
          assistantMessage: existingReply,
          usage,
        };
      }
    }

    let paidSource = 'free';
    if (isPremiumActive(user.premium_until)) {
      paidSource = 'subscription';
    } else {
      const used = await repo.countUserQuestions(client, userId);
      if (used >= env.FREE_QUESTION_LIMIT) {
        const decremented = await repo.decrementPaidQuestionCredit(client, userId);
        if (!decremented) {
          throw new AppError(
            402,
            'QUESTION_LIMIT_REACHED',
            `Free limit reached (${env.FREE_QUESTION_LIMIT} questions). Pay ₹${(env.EXTRA_QUESTION_PRICE_PAISE / 100).toFixed(0)} for this question or upgrade to a plan.`
          );
        }
        paidSource = 'paid_question';
      }
    }

    const history = await repo.listRecentMessages(client, kundliId, 12);
    const userMessage = await repo.insertMessage(client, {
      kundliId,
      userId,
      role: 'user',
      content: message,
      clientMessageId,
      paidSource,
    });

    return {
      duplicate: false,
      kundli,
      history,
      userMessage,
      paidSource,
    };
  });

  if (reserved.duplicate) {
    return {
      reply: reserved.assistantMessage?.content || '',
      userMessage: formatMessage(reserved.userMessage),
      assistantMessage: formatMessage(reserved.assistantMessage),
      usage: reserved.usage,
      reused: true,
    };
  }

  // 2. Call AI provider OUTSIDE any DB transaction
  let aiResult;
  try {
    aiResult = await generateAstrologyReply({
      kundli: reserved.kundli,
      history: reserved.history,
      message,
      language,
    });
  } catch (err) {
    // Refund the question slot by deleting the unanswered user message & restoring paid credit if used
    await withTransaction(async (client) => {
      await repo.deleteMessageById(client, reserved.userMessage.id);
      if (reserved.paidSource === 'paid_question') {
        await repo.refundPaidQuestionCredit(client, userId);
      }
    }).catch(() => {});
    throw err;
  }

  // 3. Persist assistant reply + compute updated usage
  const assistantMessage = await repo.insertMessage(pool, {
    kundliId,
    userId,
    role: 'assistant',
    content: aiResult.reply,
    provider: aiResult.provider,
    tokensUsed: aiResult.tokensUsed,
    paidSource: 'assistant',
  });

  const freshUser = await repo.getUserPremiumStatus(pool, userId);
  const usage = await computeUsage(pool, userId, freshUser);

  return {
    reply: assistantMessage.content,
    userMessage: formatMessage(reserved.userMessage),
    assistantMessage: formatMessage(assistantMessage),
    usage,
  };
}

module.exports = {
  getUsage,
  getUsageHistory,
  listKundlis,
  createOrReuseKundli,
  getChatHistory,
  sendChatMessage,
};
