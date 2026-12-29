const request = require('supertest');
const { pool } = require('../src/db/pool');
const { app } = require('../src/app');

const runSuffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const testEmail = `test.${runSuffix}@example.com`;
const testPhone = `98${String(runSuffix).slice(-8)}`;
const otpPhone = `97${String(runSuffix).slice(-8)}`;
const createdUserIds = [];

describe('Phase 1: Auth, Authorization, Profile & Birth Details (Neon PostgreSQL)', () => {
  let accessToken;
  let refreshToken;
  let referralCode;
  let addressId;

  afterAll(async () => {
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM otps WHERE destination LIKE $1', [`%${String(runSuffix).slice(-8)}`]);
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
    } finally {
      await pool.end();
    }
  });

  test('GET /health and GET /ready return 200', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);
    expect(health.body.data.phase).toBe('complete');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('connected');
  });

  test('POST /api/v1/auth/register creates user + Nakshatra Aura birth profile', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Aarav Sharma',
        email: testEmail,
        phone: testPhone,
        password: 'StrongPassword123!',
        rememberDevice: true,
        birthProfile: {
          name: 'Aarav Sharma',
          birthDate: '1998-05-14',
          birthTime: '07:45',
          placeName: 'Jaipur, Rajasthan, India',
          place: {
            id: 1269515,
            name: 'Jaipur',
            admin1: 'Rajasthan',
            country: 'India',
            latitude: 26.9124,
            longitude: 75.7873,
            timeZone: 'Asia/Kolkata',
          },
          rememberOnDevice: true,
        },
      });

    expect(res.status).toBe(201);
    createdUserIds.push(res.body.data.user.id);
    accessToken = res.body.data.accessToken;
    refreshToken = res.body.data.refreshToken;
    referralCode = res.body.data.user.referralCode;

    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(testEmail);
    expect(res.body.data.user.phone).toBe(`+91${testPhone}`);
    expect(res.body.data.user.role).toBe('customer');
    expect(res.body.data.user.referralCode).toBeTruthy();
    expect(res.body.data.birthProfile.dob).toBe('1998-05-14');
    expect(res.body.data.birthProfile.timezone).toBe('Asia/Kolkata');
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  test('Duplicate register returns 409 conflict', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Duplicate User',
      email: testEmail,
      password: 'StrongPassword123!',
    });
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/v1/auth/login succeeds with email+password and rejects bad password', async () => {
    const bad = await request(app).post('/api/v1/auth/login').send({
      email: testEmail,
      password: 'WrongPassword!',
    });
    expect(bad.status).toBe(401);

    const good = await request(app).post('/api/v1/auth/login').send({
      email: testEmail,
      password: 'StrongPassword123!',
    });
    expect(good.status).toBe(200);
    expect(good.body.data.accessToken).toBeTruthy();
    expect(good.body.data.birthProfile.placeName).toBe('Jaipur, Rajasthan, India');
  });

  test('Protected /api/v1/me routes require valid Bearer token', async () => {
    const unauth = await request(app).get('/api/v1/me');
    expect(unauth.status).toBe(401);

    const me = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.name).toBe('Aarav Sharma');
    expect(me.body.data.birthProfile.birthTime).toBe('07:45');
  });

  test('PUT /api/v1/me/birth-profile updates birth details', async () => {
    const res = await request(app)
      .put('/api/v1/me/birth-profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        birthDate: '1998-05-14',
        birthTime: '08:15',
        placeName: 'Dehradun, Uttarakhand, India',
        latitude: 30.3165,
        longitude: 78.0322,
        timeZone: 'Asia/Kolkata',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.birthProfile.placeName).toBe('Dehradun, Uttarakhand, India');
    expect(res.body.data.birthProfile.birthTime).toBe('08:15');
  });

  test('Addresses CRUD works and enforces single default address', async () => {
    const created = await request(app)
      .post('/api/v1/me/addresses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Aarav Sharma',
        phone: testPhone,
        line1: '12 Rajpur Road',
        city: 'Dehradun',
        state: 'Uttarakhand',
        pincode: '248001',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.address.isDefault).toBe(true);
    addressId = created.body.data.address.id;

    const dash = await request(app)
      .get('/api/v1/me/dashboard')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.profileComplete).toBe(true);
    expect(dash.body.data.summary.addressCount).toBe(1);

    const del = await request(app)
      .delete(`/api/v1/me/addresses/${addressId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(del.status).toBe(200);
  });

  test('Customer is forbidden from /api/v1/admin/users (authorization)', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  test('POST /api/v1/auth/refresh rotates refresh token and invalidates old one', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.data.refreshToken).not.toBe(refreshToken);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(reuse.status).toBe(401);
  });

  test('OTP register flow works with referralCode when dev OTP is enabled', async () => {
    const reqOtp = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: otpPhone, purpose: 'login' });

    expect(reqOtp.status).toBe(200);
    if (!reqOtp.body.data.devOtp) {
      return;
    }

    const verify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({
        phone: otpPhone,
        code: reqOtp.body.data.devOtp,
        name: 'Meera Iyer',
        referralCode,
      });

    expect(verify.status).toBe(200);
    expect(verify.body.data.isNewUser).toBe(true);
    expect(verify.body.data.user.referredBy).toBe(createdUserIds[0]);
    expect(verify.body.data.user.phoneVerified).toBe(true);
    createdUserIds.push(verify.body.data.user.id);
  });
});
