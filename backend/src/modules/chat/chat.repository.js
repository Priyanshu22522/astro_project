async function getUserForQuotaLock(db, userId) {
  const { rows } = await db.query(
    `SELECT id, premium_until, paid_question_credits, paid_kundli_credits, token_balance
     FROM users WHERE id = $1 FOR UPDATE`,
    [userId]
  );
  return rows[0] || null;
}

async function getUserPremiumStatus(db, userId) {
  const { rows } = await db.query(
    `SELECT premium_until, paid_question_credits, paid_kundli_credits, token_balance
     FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0] || null;
}

async function decrementPaidQuestionCredit(db, userId) {
  const { rows } = await db.query(
    `UPDATE users
     SET paid_question_credits = paid_question_credits - 1
     WHERE id = $1 AND paid_question_credits > 0
     RETURNING paid_question_credits`,
    [userId]
  );
  return rows[0] || null;
}

async function refundPaidQuestionCredit(db, userId) {
  await db.query(
    `UPDATE users SET paid_question_credits = paid_question_credits + 1 WHERE id = $1`,
    [userId]
  );
}

async function decrementPaidKundliCredit(db, userId) {
  const { rows } = await db.query(
    `UPDATE users
     SET paid_kundli_credits = paid_kundli_credits - 1
     WHERE id = $1 AND paid_kundli_credits > 0
     RETURNING paid_kundli_credits`,
    [userId]
  );
  return rows[0] || null;
}

async function refundPaidKundliCredit(db, userId) {
  await db.query(
    `UPDATE users SET paid_kundli_credits = paid_kundli_credits + 1 WHERE id = $1`,
    [userId]
  );
}

async function countUserKundlis(db, userId) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS cnt FROM kundlis WHERE user_id = $1`,
    [userId]
  );
  return rows[0].cnt;
}

async function countUserQuestions(db, userId) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS cnt FROM messages WHERE user_id = $1 AND role = 'user' AND paid_source = 'free'`,
    [userId]
  );
  return rows[0].cnt;
}

async function countTotalUserQuestions(db, userId) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS cnt FROM messages WHERE user_id = $1 AND role = 'user'`,
    [userId]
  );
  return rows[0].cnt;
}

async function listQuestionUsageHistory(db, userId, limit = 50) {
  const { rows } = await db.query(
    `SELECT m.id, m.kundli_id, k.person_name, m.content, m.paid_source, m.created_at
     FROM messages m
     LEFT JOIN kundlis k ON k.id = m.kundli_id
     WHERE m.user_id = $1 AND m.role = 'user'
     ORDER BY m.created_at DESC
     LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function findKundliByHash(db, userId, inputHash) {
  const { rows } = await db.query(
    `SELECT * FROM kundlis WHERE user_id = $1 AND input_hash = $2 LIMIT 1`,
    [userId, inputHash]
  );
  return rows[0] || null;
}

async function createKundli(
  db,
  {
    userId,
    personName,
    dob,
    time,
    gender = null,
    place,
    latitude,
    longitude,
    timezone,
    inputHash,
    rashi,
    nakshatra,
    chart,
    provider,
    isSample,
  }
) {
  const { rows } = await db.query(
    `INSERT INTO kundlis (
       user_id, person_name, dob, birth_time, gender, place,
       latitude, longitude, timezone,
       input_hash, rashi, nakshatra, chart, provider, is_sample
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15)
     RETURNING *`,
    [
      userId,
      personName,
      dob,
      time,
      gender,
      place,
      latitude,
      longitude,
      timezone,
      inputHash,
      rashi,
      nakshatra,
      JSON.stringify(chart || {}),
      provider,
      Boolean(isSample),
    ]
  );
  return rows[0];
}

async function listUserKundlis(db, userId) {
  const { rows } = await db.query(
    `SELECT k.*,
            (SELECT count(*)::int FROM messages m
             WHERE m.kundli_id = k.id
               AND m.created_at > now() - interval '30 days') AS message_count
     FROM kundlis k
     WHERE k.user_id = $1
     ORDER BY k.created_at DESC`,
    [userId]
  );
  return rows;
}

async function findKundliByIdForUser(db, userId, kundliId) {
  const { rows } = await db.query(
    `SELECT * FROM kundlis WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [kundliId, userId]
  );
  return rows[0] || null;
}

async function listRecentMessages(db, kundliId, limit = 100) {
  const { rows } = await db.query(
    `SELECT id, kundli_id, role, content, client_message_id, provider, created_at
     FROM messages
     WHERE kundli_id = $1
       AND created_at > now() - interval '30 days'
     ORDER BY created_at ASC
     LIMIT $2`,
    [kundliId, limit]
  );
  return rows;
}

async function findMessageByClientId(db, kundliId, clientMessageId) {
  const { rows } = await db.query(
    `SELECT id, kundli_id, role, content, client_message_id, provider, created_at
     FROM messages
     WHERE kundli_id = $1 AND client_message_id = $2
     LIMIT 1`,
    [kundliId, clientMessageId]
  );
  return rows[0] || null;
}

async function findAssistantReplyAfter(db, kundliId, userMessageCreatedAt) {
  const { rows } = await db.query(
    `SELECT id, kundli_id, role, content, client_message_id, provider, created_at
     FROM messages
     WHERE kundli_id = $1
       AND role = 'assistant'
       AND created_at >= $2
     ORDER BY created_at ASC
     LIMIT 1`,
    [kundliId, userMessageCreatedAt]
  );
  return rows[0] || null;
}

async function insertMessage(
  db,
  {
    kundliId,
    userId,
    role,
    content,
    clientMessageId = null,
    provider = null,
    tokensUsed = null,
    paidSource = null,
  }
) {
  const source = paidSource || (role === 'assistant' ? 'assistant' : 'free');
  const { rows } = await db.query(
    `INSERT INTO messages (kundli_id, user_id, role, content, client_message_id, provider, tokens_used, paid_source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, kundli_id, role, content, client_message_id, provider, paid_source, created_at`,
    [kundliId, userId, role, content, clientMessageId, provider, tokensUsed, source]
  );
  return rows[0];
}

async function deleteMessageById(db, messageId) {
  await db.query(`DELETE FROM messages WHERE id = $1`, [messageId]);
}

module.exports = {
  getUserForQuotaLock,
  getUserPremiumStatus,
  decrementPaidQuestionCredit,
  refundPaidQuestionCredit,
  decrementPaidKundliCredit,
  refundPaidKundliCredit,
  countUserKundlis,
  countUserQuestions,
  countTotalUserQuestions,
  listQuestionUsageHistory,
  findKundliByHash,
  createKundli,
  listUserKundlis,
  findKundliByIdForUser,
  listRecentMessages,
  findMessageByClientId,
  findAssistantReplyAfter,
  insertMessage,
  deleteMessageById,
};
