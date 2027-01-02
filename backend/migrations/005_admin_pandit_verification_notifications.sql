-- Migration 005: Admin Panel Upgrades, Pandit Verification Workflow,
-- Notifications Center, Consultation Disputes, Payment Metadata & Audit Improvements.
-- Fully additive & idempotent. Preserves all existing Phase 1-4 tables and data.

-- 1. Account suspension reason & metadata on users
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

-- 2. Pandit verification workflow (pending | approved | rejected | suspended)
ALTER TABLE pandit_profiles
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected', 'suspended')),
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS qualifications text,
  ADD COLUMN IF NOT EXISTS verification_documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS docs_requested boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS docs_request_note text,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- Backfill existing verified pandits so nothing working breaks
UPDATE pandit_profiles
SET verification_status = 'approved',
    verified_at = COALESCE(verified_at, updated_at)
WHERE is_verified = true AND verification_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_pandit_profiles_verification
  ON pandit_profiles (verification_status, is_available);

-- 3. Consultation dispute / complaint tracking & review timestamp
ALTER TABLE consultations
  ADD COLUMN IF NOT EXISTS dispute_status text NOT NULL DEFAULT 'none'
    CHECK (dispute_status IN ('none', 'open', 'investigating', 'resolved')),
  ADD COLUMN IF NOT EXISTS dispute_reason text,
  ADD COLUMN IF NOT EXISTS dispute_notes text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

-- 4. Additional metadata on payments & credit_purchases
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS failure_reason text;

ALTER TABLE credit_purchases
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS failure_reason text;

-- 5. User-facing Notification Center
CREATE TABLE IF NOT EXISTS notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL DEFAULT 'info'
    CHECK (type IN ('info', 'success', 'warning', 'error', 'payment', 'subscription', 'consultation', 'pandit', 'wallet')),
  title      text NOT NULL,
  message    text NOT NULL,
  link       text,
  metadata   jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read    boolean NOT NULL DEFAULT false,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, is_read, created_at DESC);

-- 6. Index on audit_logs for fast admin activity log queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs (created_at DESC);
