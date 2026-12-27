# Nakshatra Aura Backend — Phase 1

Node.js · Express · PostgreSQL (Neon) backend implementing **Phase 1**:
1. User Authentication & Authorization (Register, Login, OTP, JWT access tokens, rotating refresh tokens, role-based access control)
2. Neon PostgreSQL connection, transactional migrations, and full data flow
3. Exact data models aligned with the frontend (`https://astro-y6r4.netlify.app/`)

## Database Setup (Neon)

Linked project: `astrology-platform` (`falling-truth-52417217`)  
Branch: `production` (`br-soft-flower-brn7zd4b`)  
Org: `org-lingering-fire-96637074`

Root `.env` holds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (pulled via `neon env pull`).  
App secrets (`JWT_ACCESS_SECRET`, `OTP_PEPPER`) live in `backend/.env` (see `.env.example`).

## Commands

```bash
cd backend
npm install
npm run migrate       # Applies migrations/001_phase1_auth_and_profile.sql to Neon
npm test              # Runs Phase 1 integration tests
npm run dev           # Starts server with nodemon on http://localhost:5000
npm start             # Production start
```

Optional admin bootstrap (reads `SEED_ADMIN_*` from env):
```bash
npm run seed:admin
```

## Phase 1 Endpoints (`/api/v1`)

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness check |
| GET | `/ready` | Public | PostgreSQL readiness check |
| POST | `/api/v1/auth/register` | Public | Register with `name`, `email` and/or `phone`, `password`, optional `referralCode` & `birthProfile` |
| POST | `/api/v1/auth/login` | Public | Login with `email` / `phone` / `identifier` + `password` |
| POST | `/api/v1/auth/otp/request` | Public | Request 6-digit OTP (1/min, 5/hr per destination) |
| POST | `/api/v1/auth/otp/verify` | Public | Verify OTP; registers or logs in user |
| POST | `/api/v1/auth/refresh` | Public | Rotate refresh token (cookie or body) |
| POST | `/api/v1/auth/logout` | Public/Auth | Revoke refresh token (`allDevices: true` when authenticated) |
| POST | `/api/v1/auth/change-password` | Customer+ | Change or set password; revokes other sessions |
| GET, PATCH | `/api/v1/me` | Customer+ | Get or update user profile |
| POST | `/api/v1/me/email/verify` | Customer+ | Request (no `code`) or verify (`code`) email OTP |
| GET, PUT | `/api/v1/me/birth-profile` | Customer+ | Get or upsert Nakshatra Aura birth details |
| GET, POST | `/api/v1/me/addresses` | Customer+ | List or add saved addresses |
| PATCH, DELETE | `/api/v1/me/addresses/:id` | Customer+ | Edit or remove own address |
| GET | `/api/v1/me/dashboard` | Customer+ | Profile completion & account summary |
| GET | `/api/v1/admin/users` | Admin/Staff | Paginated user listing |
| PATCH | `/api/v1/admin/users/:id` | Admin | Update user role/status (writes `audit_logs`) |
