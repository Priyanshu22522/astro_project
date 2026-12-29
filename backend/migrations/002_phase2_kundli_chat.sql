-- Phase 2 & 3: Kundlis, AI Chat Messages, and Premium Usage Support
-- Safe to run against existing Phase 1 database (uses ALTER TABLE / IF NOT EXISTS).
-- Does NOT modify or drop existing Phase 1 tables or data.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS premium_until timestamptz;

CREATE TABLE IF NOT EXISTS kundlis (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  person_name text NOT NULL,
  dob         date NOT NULL,
  birth_time  time,
  place       text NOT NULL,
  latitude    numeric(9, 6),
  longitude   numeric(9, 6),
  timezone    text,
  input_hash  text NOT NULL,
  rashi       text,
  nakshatra   text,
  chart       jsonb NOT NULL DEFAULT '{}'::jsonb,
  provider    text NOT NULL DEFAULT 'sample',
  is_sample   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, input_hash)
);

CREATE INDEX IF NOT EXISTS idx_kundlis_user_created
  ON kundlis (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kundli_id         uuid NOT NULL REFERENCES kundlis(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role              text NOT NULL CHECK (role IN ('user', 'assistant')),
  content           text NOT NULL,
  client_message_id uuid,
  provider          text,
  tokens_used       int,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kundli_id, client_message_id)
);

CREATE INDEX IF NOT EXISTS idx_messages_kundli_created
  ON messages (kundli_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_messages_user_role
  ON messages (user_id, role);
