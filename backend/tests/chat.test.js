const crypto = require('crypto');
const request = require('supertest');
const { pool } = require('../src/db/pool');
const { app } = require('../src/app');

const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const user1Email = `chat1.${runId}@example.com`;
const user2Email = `chat2.${runId}@example.com`;
const createdUserIds = [];

describe('Phase 2 & 3: Kundli, Usage Limits & AI Chatbot (Neon PostgreSQL)', () => {
  let token1;
  let token2;
  let kundli1Id;
  let user1Id;

  beforeAll(async () => {
    const r1 = await request(app).post('/api/v1/auth/register').send({
      name: 'Chat Tester One',
      email: user1Email,
      password: 'StrongPassword123!',
    });
    expect(r1.status).toBe(201);
    token1 = r1.body.data.accessToken;
    user1Id = r1.body.data.user.id;
    createdUserIds.push(user1Id);

    const r2 = await request(app).post('/api/v1/auth/register').send({
      name: 'Chat Tester Two',
      email: user2Email,
      password: 'StrongPassword123!',
    });
    expect(r2.status).toBe(201);
    token2 = r2.body.data.accessToken;
    createdUserIds.push(r2.body.data.user.id);
  });

  afterAll(async () => {
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
    } finally {
      await pool.end();
    }
  });

  test('Unauthenticated requests to /usage, /kundli, /chat are rejected (401)', async () => {
    const u = await request(app).get('/api/v1/usage');
    const k = await request(app).get('/api/v1/kundli');
    const c = await request(app).post('/api/v1/chat').send({ message: 'hi' });
    expect(u.status).toBe(401);
    expect(k.status).toBe(401);
    expect(c.status).toBe(401);
  });

  test('Initial /usage returns free limits (2 Kundlis, 5 questions)', async () => {
    const res = await request(app)
      .get('/api/v1/usage')
      .set('Authorization', `Bearer ${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.premium).toBe(false);
    expect(res.body.data.kundliLeft).toBe(2);
    expect(res.body.data.questionsLeft).toBe(5);
  });

  test('POST /kundli creates, reuses duplicates, and blocks 3rd Kundli with 402', async () => {
    const payload = {
      personName: 'Aarav',
      dob: '1998-05-14',
      time: '07:45',
      place: 'Jaipur, Rajasthan, India',
      latitude: 26.9124,
      longitude: 75.7873,
      timezone: 'Asia/Kolkata',
    };

    const k1 = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${token1}`)
      .send(payload);
    expect(k1.status).toBe(201);
    expect(k1.body.data.reused).toBe(false);
    expect(k1.body.data.kundli.dob).toBe('1998-05-14');
    kundli1Id = k1.body.data.kundli.id;

    // Duplicate reuses existing without consuming quota
    const dup = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${token1}`)
      .send(payload);
    expect(dup.status).toBe(200);
    expect(dup.body.data.reused).toBe(true);
    expect(dup.body.data.kundli.id).toBe(kundli1Id);

    // 2nd unique Kundli succeeds
    const k2 = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${token1}`)
      .send({ personName: 'Meera', dob: '1999-02-10', time: null, place: 'Delhi, India' });
    expect(k2.status).toBe(201);
    expect(k2.body.data.kundli.time).toBeNull();

    // 3rd unique Kundli blocked with 402
    const k3 = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${token1}`)
      .send({ personName: 'Rohan', dob: '2000-09-01', time: '10:00', place: 'Mumbai, India' });
    expect(k3.status).toBe(402);
    expect(k3.body.error.code).toBe('KUNDLI_LIMIT_REACHED');
  });

  test('Another user cannot read or chat on User 1 Kundli (404 isolation)', async () => {
    const read = await request(app)
      .get(`/api/v1/chat/${kundli1Id}`)
      .set('Authorization', `Bearer ${token2}`);
    expect(read.status).toBe(404);

    const send = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token2}`)
      .send({ kundliId: kundli1Id, message: 'Trying to peek' });
    expect(send.status).toBe(404);
  });

  test('POST /chat enforces 5 free questions, idempotency, and returns 402 on 6th', async () => {
    const clientMsgId = crypto.randomUUID();

    // Question 1 with clientMessageId
    const q1 = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token1}`)
      .send({ kundliId: kundli1Id, message: 'Question 1', clientMessageId: clientMsgId });
    expect(q1.status).toBe(200);
    expect(q1.body.data.reply).toBeTruthy();
    expect(q1.body.data.usage.questionsLeft).toBe(4);

    // Retry same clientMessageId -> reused, does NOT deduct quota
    const q1Retry = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token1}`)
      .send({ kundliId: kundli1Id, message: 'Question 1', clientMessageId: clientMsgId });
    expect(q1Retry.status).toBe(200);
    expect(q1Retry.body.data.reused).toBe(true);
    expect(q1Retry.body.data.usage.questionsLeft).toBe(4);

    // Questions 2..5
    for (let i = 2; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/v1/chat')
        .set('Authorization', `Bearer ${token1}`)
        .send({ kundliId: kundli1Id, message: `Question ${i}` });
      expect(res.status).toBe(200);
      expect(res.body.data.usage.questionsLeft).toBe(5 - i);
    }

    // Question 6 -> 402
    const q6 = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token1}`)
      .send({ kundliId: kundli1Id, message: 'Question 6' });
    expect(q6.status).toBe(402);
    expect(q6.body.error.code).toBe('QUESTION_LIMIT_REACHED');

    // History contains 10 messages (5 user + 5 assistant)
    const hist = await request(app)
      .get(`/api/v1/chat/${kundli1Id}`)
      .set('Authorization', `Bearer ${token1}`);
    expect(hist.status).toBe(200);
    expect(hist.body.data.messages.length).toBe(10);
  }, 30_000);

  test('Activating premium lifts Kundli & question limits', async () => {
    await pool.query(
      `UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`,
      [user1Id]
    );

    const k3 = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${token1}`)
      .send({ personName: 'Rohan', dob: '2000-09-01', time: '10:00', place: 'Mumbai, India' });
    expect(k3.status).toBe(201);

    const q6 = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token1}`)
      .send({ kundliId: kundli1Id, message: 'Premium Question 6' });
    expect(q6.status).toBe(200);
    expect(q6.body.data.usage.premium).toBe(true);
    expect(q6.body.data.usage.kundliLeft).toBeNull();
    expect(q6.body.data.usage.questionsLeft).toBeNull();
  }, 30_000);
});
