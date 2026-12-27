-- Phase 1: User Authentication, Authorization, Profiles, Birth Details & Addresses
-- Aligned with Nakshatra Aura (https://astro-y6r4.netlify.app/) and the Backend Blueprint.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE IF NOT EXISTS users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text,
  phone             text UNIQUE,
  email             citext UNIQUE,
  password_hash     text,
  phone_verified_at timestamptz,
  email_verified_at timestamptz,
  role              text NOT NULL DEFAULT 'customer'
                    CHECK (role IN ('customer', 'admin', 'staff')),
  status            text NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'blocked', 'deleted')),
  referral_code     text UNIQUE NOT NULL,
  referred_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  remember_device   boolean NOT NULL DEFAULT false,
  last_login_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (phone IS NOT NULL OR email IS NOT NULL),
  CHECK (referred_by IS DISTINCT FROM id)
);

CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users (referred_by) WHERE referred_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS otps (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination text NOT NULL,
  channel     text NOT NULL DEFAULT 'phone'
              CHECK (channel IN ('phone', 'email')),
  purpose     text NOT NULL
              CHECK (purpose IN ('login', 'verify_email', 'verify_phone')),
  code_hash   text NOT NULL,
  attempts    int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otps_lookup
  ON otps (destination, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text UNIQUE NOT NULL,
  user_agent  text,
  ip_address  text,
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active
  ON refresh_tokens (user_id, expires_at)
  WHERE revoked_at IS NULL;

-- Matches Nakshatra Aura's birth-chart form fields:
-- name, birthDate, birthTime, place { id, name, admin1, country, latitude, longitude, timeZone }, placeName, rememberOnDevice
CREATE TABLE IF NOT EXISTS birth_profiles (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name          text,
  dob                date NOT NULL,
  birth_time         time,
  place_id           text,
  place_name         text NOT NULL,
  admin1             text,
  country            text,
  latitude           numeric(9, 6) NOT NULL,
  longitude          numeric(9, 6) NOT NULL,
  timezone           text NOT NULL,
  remember_on_device boolean NOT NULL DEFAULT false,
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS addresses (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  phone      text NOT NULL,
  line1      text NOT NULL,
  line2      text,
  city       text NOT NULL,
  state      text NOT NULL,
  pincode    text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_addresses_one_default_per_user
  ON addresses (user_id)
  WHERE is_default = true;

CREATE TABLE IF NOT EXISTS audit_logs (
  id         bigserial PRIMARY KEY,
  actor_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  text,
  diff       jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_id, created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_addresses_updated_at ON addresses;
CREATE TRIGGER trg_addresses_updated_at
  BEFORE UPDATE ON addresses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_birth_profiles_updated_at ON birth_profiles;
CREATE TRIGGER trg_birth_profiles_updated_at
  BEFORE UPDATE ON birth_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
