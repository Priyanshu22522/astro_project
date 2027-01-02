-- Migration 004: Pandit/Astrologer Role, Virtual Token Wallet (100 Tokens = 1 Coin),
-- 2 Free Questions / ₹20 Extra Question, 1 Free Kundli, Consultations, Gender & Language Preference.
-- Fully additive & idempotent. Preserves all existing data.

-- 1. Expand users.role to include 'pandit' and add credits, tokens, and language preference
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('customer', 'pandit', 'admin', 'staff'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml')),
  ADD COLUMN IF NOT EXISTS paid_question_credits int NOT NULL DEFAULT 0
    CHECK (paid_question_credits >= 0),
  ADD COLUMN IF NOT EXISTS paid_kundli_credits int NOT NULL DEFAULT 0
    CHECK (paid_kundli_credits >= 0),
  ADD COLUMN IF NOT EXISTS token_balance bigint NOT NULL DEFAULT 0
    CHECK (token_balance >= 0);

-- 2. Optional gender on birth_profiles and kundlis
ALTER TABLE birth_profiles
  ADD COLUMN IF NOT EXISTS gender text
    CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say'));

ALTER TABLE kundlis
  ADD COLUMN IF NOT EXISTS gender text
    CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say'));

-- 3. Track how each chat message was funded (free | subscription | paid_question | token)
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS paid_source text NOT NULL DEFAULT 'free'
    CHECK (paid_source IN ('free', 'subscription', 'paid_question', 'token', 'assistant'));

-- 4. Track paid single-question (₹20) and extra-Kundli credit purchases
CREATE TABLE IF NOT EXISTS credit_purchases (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind                text NOT NULL CHECK (kind IN ('question', 'kundli')),
  quantity            int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  amount_paise        bigint NOT NULL CHECK (amount_paise >= 0),
  provider_order_id   text UNIQUE NOT NULL,
  provider_payment_id text UNIQUE,
  status              text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'captured', 'failed')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_purchases_user ON credit_purchases (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_credit_purchases_updated_at ON credit_purchases;
CREATE TRIGGER trg_credit_purchases_updated_at
  BEFORE UPDATE ON credit_purchases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. Virtual Token Wallet Transactions (100 Tokens = 1 Coin; distinct from real INR)
CREATE TABLE IF NOT EXISTS token_wallet_transactions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          text NOT NULL CHECK (type IN ('credit', 'debit')),
  tokens        bigint NOT NULL CHECK (tokens > 0),
  coins         numeric(12, 2) NOT NULL CHECK (coins > 0),
  reason        text NOT NULL,
  reference_id  text,
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_token_wallet_tx_user
  ON token_wallet_transactions (user_id, created_at DESC);

-- 6. Pandit / Astrologer Profiles
CREATE TABLE IF NOT EXISTS pandit_profiles (
  user_id               uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile_picture       text,
  experience_years      int NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  areas_of_expertise    text[] NOT NULL DEFAULT '{}'::text[],
  languages_known       text[] NOT NULL DEFAULT '{}'::text[],
  specializations       text[] NOT NULL DEFAULT '{}'::text[],
  bio                   text,
  consultation_fee_paise bigint NOT NULL DEFAULT 49900 CHECK (consultation_fee_paise >= 0),
  availability          jsonb NOT NULL DEFAULT '{"days":["Mon","Tue","Wed","Thu","Fri","Sat"],"slots":["10:00-13:00","16:00-20:00"]}'::jsonb,
  is_available          boolean NOT NULL DEFAULT true,
  is_verified           boolean NOT NULL DEFAULT false,
  rating_avg            numeric(3, 2) NOT NULL DEFAULT 0,
  rating_count          int NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_pandit_profiles_updated_at ON pandit_profiles;
CREATE TRIGGER trg_pandit_profiles_updated_at
  BEFORE UPDATE ON pandit_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. Consultation Requests (Customer <-> Pandit)
CREATE TABLE IF NOT EXISTS consultations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pandit_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kundli_id      uuid REFERENCES kundlis(id) ON DELETE SET NULL,
  topic          text NOT NULL,
  notes          text,
  preferred_date date,
  fee_paise      bigint NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
  status         text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'completed', 'cancelled')),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  pandit_notes   text,
  rating         int CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  review         text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consultations_pandit ON consultations (pandit_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_user ON consultations (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_consultations_updated_at ON consultations;
CREATE TRIGGER trg_consultations_updated_at
  BEFORE UPDATE ON consultations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8. Pandit Withdrawal Requests
CREATE TABLE IF NOT EXISTS pandit_withdrawals (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_paise   bigint NOT NULL CHECK (amount_paise > 0),
  payout_method  text NOT NULL DEFAULT 'upi',
  payout_details text NOT NULL,
  status         text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'rejected')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pandit_withdrawals_pandit
  ON pandit_withdrawals (pandit_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_pandit_withdrawals_updated_at ON pandit_withdrawals;
CREATE TRIGGER trg_pandit_withdrawals_updated_at
  BEFORE UPDATE ON pandit_withdrawals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 9. Update default platform settings for new limits and token conversion
INSERT INTO settings (key, value) VALUES
  ('free_question_limit', '2'::jsonb),
  ('free_kundli_limit', '1'::jsonb),
  ('extra_question_price_paise', '2000'::jsonb),
  ('extra_kundli_price_paise', '4900'::jsonb),
  ('tokens_per_coin', '100'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
