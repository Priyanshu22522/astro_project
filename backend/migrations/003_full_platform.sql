-- Phase 4-9: Full Platform Schema (Catalog, Cart, Wishlist, Coupons, Orders, Payments,
-- Webhooks, Subscriptions, Bookings, Reviews, Recommendations, Conversations, Daily Usage,
-- Referrals, Wallet, Fraud Flags, Settings).
-- Additive & idempotent. Preserves all Phase 1-3 tables and data untouched.

-- 1. Daily chat quota (Blueprint Section 4.2 & 7.3)
CREATE TABLE IF NOT EXISTS daily_usage (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  used       int NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (user_id, usage_date)
);

-- 2. Conversations (Blueprint Section 4.2) linked to existing kundlis
CREATE TABLE IF NOT EXISTS conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kundli_id  uuid NOT NULL REFERENCES kundlis(id) ON DELETE CASCADE,
  title      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations (user_id, created_at DESC);

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages (conversation_id, created_at ASC)
  WHERE conversation_id IS NOT NULL;

-- 3. Catalog, Recommendations, Plans, Cart, Wishlist, Coupons
CREATE TABLE IF NOT EXISTS categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id  uuid REFERENCES categories(id) ON DELETE SET NULL,
  name       text NOT NULL,
  slug       text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id),
  name        text NOT NULL,
  slug        text UNIQUE NOT NULL,
  subtitle    text,
  detail      text,
  description text,
  tag         text,
  price_paise bigint NOT NULL CHECK (price_paise >= 0),
  mrp_paise   bigint CHECK (mrp_paise IS NULL OR mrp_paise >= 0),
  stock       int NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_category_active ON products (category_id, is_active);

CREATE TABLE IF NOT EXISTS product_images (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url        text NOT NULL,
  position   int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images (product_id, position);

CREATE TABLE IF NOT EXISTS recommendation_rules (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  topic      text,
  rashi      text,
  nakshatra  text,
  priority   int NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS recommendation_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  message_id uuid REFERENCES messages(id) ON DELETE SET NULL,
  clicked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plans (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind              text NOT NULL CHECK (kind IN ('subscription', 'booking')),
  name              text NOT NULL,
  slug              text UNIQUE,
  description       text,
  duration_days     int,
  duration_months   int,
  price_paise       bigint NOT NULL CHECK (price_paise >= 0),
  questions_per_day int CHECK (questions_per_day IS NULL OR questions_per_day >= 0),
  benefits          jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(duration_days, duration_months) = 1)
);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity   int NOT NULL CHECK (quantity > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS wishlist_items (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code               citext UNIQUE NOT NULL,
  type               text NOT NULL CHECK (type IN ('percent', 'flat')),
  value              int NOT NULL CHECK (value > 0),
  min_order_paise    bigint NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  max_discount_paise bigint CHECK (max_discount_paise IS NULL OR max_discount_paise >= 0),
  usage_limit        int CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_user_limit     int NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  starts_at          timestamptz,
  ends_at            timestamptz,
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- 4. Orders, Payments, Webhooks, Subscriptions, Bookings, Reviews
CREATE TABLE IF NOT EXISTS orders (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status                  text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','processing','shipped','delivered',
                      'completed','cancelled','expired','refunded')),
  subtotal_paise          bigint NOT NULL CHECK (subtotal_paise >= 0),
  coupon_id               uuid REFERENCES coupons(id) ON DELETE SET NULL,
  coupon_discount_paise   bigint NOT NULL DEFAULT 0 CHECK (coupon_discount_paise >= 0),
  referral_discount_paise bigint NOT NULL DEFAULT 0 CHECK (referral_discount_paise >= 0),
  wallet_used_paise       bigint NOT NULL DEFAULT 0 CHECK (wallet_used_paise >= 0),
  shipping_paise          bigint NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
  total_paise             bigint NOT NULL CHECK (total_paise >= 0),
  shipping_address        jsonb,
  idempotency_key         text NOT NULL,
  expires_at              timestamptz,
  paid_at                 timestamptz,
  delivered_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_expires ON orders (status, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS one_welcome_discount ON orders (user_id)
  WHERE referral_discount_paise > 0
    AND status NOT IN ('cancelled','expired','refunded');

CREATE TABLE IF NOT EXISTS order_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id       uuid REFERENCES products(id) ON DELETE SET NULL,
  plan_id          uuid REFERENCES plans(id) ON DELETE SET NULL,
  title            text NOT NULL,
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  quantity         int NOT NULL CHECK (quantity > 0),
  CHECK (num_nonnulls(product_id, plan_id) = 1)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

CREATE TABLE IF NOT EXISTS payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider_order_id   text UNIQUE NOT NULL,
  provider_payment_id text UNIQUE,
  amount_paise        bigint NOT NULL CHECK (amount_paise >= 0),
  status              text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','captured','failed','refunded')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (order_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id     text PRIMARY KEY,
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id       uuid NOT NULL REFERENCES plans(id),
  order_item_id uuid UNIQUE NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','cancelled')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status ON subscriptions (user_id, status, ends_at);

CREATE TABLE IF NOT EXISTS bookings (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id       uuid NOT NULL REFERENCES plans(id),
  order_item_id uuid UNIQUE NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  status        text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','completed','cancelled')),
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bookings_user_status ON bookings (user_id, status, ends_at);

CREATE TABLE IF NOT EXISTS reviews (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  rating     int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

-- 5. Referrals, Wallet, Fraud Flags & Settings
CREATE TABLE IF NOT EXISTS referral_rewards (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id     uuid UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  percent      numeric(5,2) NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','credited','cancelled')),
  release_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_release ON referral_rewards (status, release_at);

CREATE TABLE IF NOT EXISTS referral_flags (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  order_id   uuid REFERENCES orders(id) ON DELETE SET NULL,
  reason     text NOT NULL,
  details    jsonb,
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_credits (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reward_id       uuid UNIQUE REFERENCES referral_rewards(id) ON DELETE SET NULL,
  amount_paise    bigint NOT NULL CHECK (amount_paise >= 0),
  remaining_paise bigint NOT NULL CHECK (remaining_paise >= 0),
  expires_at      timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_credits_user_exp ON wallet_credits (user_id, expires_at);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credit_id    uuid NOT NULL REFERENCES wallet_credits(id) ON DELETE CASCADE,
  order_id     uuid REFERENCES orders(id) ON DELETE SET NULL,
  type         text NOT NULL CHECK (type IN ('earn','redeem','restore','expire')),
  amount_paise bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Updated-at triggers for mutable tables
DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Default Platform Settings (idempotent)
INSERT INTO settings (key, value) VALUES
  ('free_questions_per_day', '1'::jsonb),
  ('shipping', '{"flat_fee_paise": 4900, "free_above_paise": 99900}'::jsonb),
  ('referral', '{"welcome_discount_pct":10,"first_reward_pct":10,"repeat_reward_pct":5,"reward_cap_paise":50000,"min_redeem_paise":10000,"expiry_months":12,"return_window_days":7,"stack_with_coupons":false}'::jsonb),
  ('ai', '{"model":"gpt-4o-mini","max_question_chars":1000}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Seed initial Nakshatra Aura catalog matching the live frontend (idempotent)
INSERT INTO categories (name, slug)
VALUES ('Ritual Remedies', 'ritual-remedies')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, subtitle, detail, description, tag, price_paise, mrp_paise, stock, is_active)
SELECT c.id, v.name, v.slug, v.subtitle, v.detail, v.description, v.tag, v.price_paise, v.mrp_paise, v.stock, true
FROM categories c
CROSS JOIN (VALUES
  ('Drishti Kavach', 'drishti-kavach', '7-Day Agarbatti Shield', 'Hand-rolled · Personal protection',
   'A calm, seven-day incense ritual hand-rolled with traditional botanicals to ground your living space and mark a quiet daily intention.',
   'Bestseller', 34900, 49900, 100),
  ('Drishti Nashta', 'drishti-nashta', 'Aura-cleansing Bath Salts', 'Rock salt · Bhimseni camphor',
   'Unrefined Himalayan rock salt infused with Bhimseni camphor for an unhurried evening soak to unwind and reset.',
   'Ritual essential', 69900, 89900, 80),
  ('Kavach Tilak', 'kavach-tilak', 'Protective Roll-on Oil', 'Oud · Vetiver · Everyday calm',
   'A pocket-sized aromatic roll-on blending earthy vetiver and soft oud notes for a steady pause throughout the day.',
   'Made for you', 54000, 69000, 90)
) AS v(name, slug, subtitle, detail, description, tag, price_paise, mrp_paise, stock)
WHERE c.slug = 'ritual-remedies'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO product_images (product_id, url, position)
SELECT p.id, v.url, 0
FROM products p
JOIN (VALUES
  ('drishti-kavach', '/products/drishti-kavach.jpg'),
  ('drishti-nashta', '/products/drishti-nashta.jpg'),
  ('kavach-tilak', '/products/kavach-tilak.jpg')
) AS v(slug, url) ON p.slug = v.slug
WHERE NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = p.id);

-- Seed recommendation rules (only if empty)
INSERT INTO recommendation_rules (product_id, topic, priority, is_active)
SELECT p.id, v.topic, v.priority, true
FROM products p
JOIN (VALUES
  ('drishti-kavach', 'peace', 10),
  ('drishti-kavach', 'home', 8),
  ('drishti-nashta', 'health', 10),
  ('drishti-nashta', 'calm', 9),
  ('kavach-tilak', 'career', 10),
  ('kavach-tilak', 'confidence', 9)
) AS v(slug, topic, priority) ON p.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM recommendation_rules rr WHERE rr.product_id = p.id AND rr.topic = v.topic
);

-- Seed subscription & booking plans (idempotent via slug)
INSERT INTO plans (kind, name, slug, description, duration_days, duration_months, price_paise, questions_per_day, benefits, is_active)
VALUES
  ('subscription', 'Monthly Guidance', 'sub-monthly', 'Stay close to shifting transits and chart themes across the month.', 30, NULL, 49900, 10, '["10 AI questions per day","Saved conversation history","Priority remedy curation"]'::jsonb, true),
  ('subscription', 'Quarterly Clarity', 'sub-quarterly', 'Three months of steady reflection tailored to your sidereal chart.', NULL, 3, 129900, 15, '["15 AI questions per day","Seasonal transit focus","Consultation booking priority"]'::jsonb, true),
  ('subscription', 'Half-Yearly Sanctuary', 'sub-half-yearly', 'Half a year of grounded perspective across career, relationships, and growth.', NULL, 6, 229900, 25, '["25 AI questions per day","Full archive access","Member-only remedy drops"]'::jsonb, true),
  ('subscription', 'Yearly Horizon', 'sub-yearly', 'A full solar cycle of reflective Vedic guidance and curated rituals.', NULL, 12, 399900, 50, '["50 AI questions per day","Annual overview support","Direct consultation discounts"]'::jsonb, true),
  ('booking', 'Weekly Consultation Pass', 'book-weekly', 'Dedicated 1-to-1 consultation window for focused guidance.', 7, NULL, 99900, NULL, '["Direct practitioner review","Chart-based Q&A session","Follow-up remedy notes"]'::jsonb, true),
  ('booking', 'Monthly Consultation Pass', 'book-monthly', 'Two structured consultation sessions across the month.', 30, NULL, 249900, NULL, '["Two 1-to-1 sessions","Personalized transit roadmap","Priority scheduling"]'::jsonb, true)
ON CONFLICT (slug) DO NOTHING;
