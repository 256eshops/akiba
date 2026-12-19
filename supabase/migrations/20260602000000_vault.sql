BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Vault tables
CREATE TABLE IF NOT EXISTS ak_runtime (name text PRIMARY KEY, setting text NOT NULL);
CREATE TABLE IF NOT EXISTS ak_wallets (
  member text PRIMARY KEY REFERENCES members(id), handle text UNIQUE NOT NULL,
  phone text UNIQUE NOT NULL, network text NOT NULL, display_name text NOT NULL,
  registration text, verified integer NOT NULL DEFAULT 0,
  suspended integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_challenges (
  member text PRIMARY KEY, phone text UNIQUE NOT NULL, network text NOT NULL,
  proof text NOT NULL, attempts integer NOT NULL, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_assets (
  id text PRIMARY KEY, owner text NOT NULL, filename text NOT NULL,
  kind text NOT NULL, bytes integer NOT NULL, ready integer NOT NULL DEFAULT 0,
  pages integer, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_chunks (
  asset text REFERENCES ak_assets(id) ON DELETE CASCADE, part integer,
  content text NOT NULL, PRIMARY KEY(asset,part)
);
CREATE TABLE IF NOT EXISTS ak_listings (
  product text PRIMARY KEY REFERENCES products(id), slug text UNIQUE NOT NULL,
  language text NOT NULL, voice text, preview text NOT NULL,
  installments integer NOT NULL, site text
);
CREATE TABLE IF NOT EXISTS ak_tiers (
  product text REFERENCES ak_listings(product), tier text,
  terms text NOT NULL, amount integer NOT NULL CHECK(amount>0),
  asset text NOT NULL REFERENCES ak_assets(id), PRIMARY KEY(product,tier)
);
CREATE TABLE IF NOT EXISTS ak_orders (
  id text PRIMARY KEY, owner text NOT NULL, product text NOT NULL,
  buyer text, browser text NOT NULL, buyer_name text NOT NULL,
  phone text NOT NULL, network text NOT NULL, affiliate text, tier text NOT NULL,
  asset text NOT NULL, stage text NOT NULL, parent text, total integer NOT NULL,
  amount integer NOT NULL CHECK(amount>0), mode text NOT NULL,
  status text NOT NULL CHECK(status IN ('pending','paid','failed')),
  created bigint NOT NULL, paid bigint, checked bigint NOT NULL DEFAULT 0, request_key text UNIQUE NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ak_balance_once ON ak_orders(parent) WHERE parent IS NOT NULL AND status <> 'failed';
CREATE INDEX IF NOT EXISTS ak_order_history ON ak_orders(buyer,browser,created);
CREATE INDEX IF NOT EXISTS ak_order_seller ON ak_orders(owner,paid);
CREATE TABLE IF NOT EXISTS ak_postings (
  event text NOT NULL, account text NOT NULL, member text, order_id text NOT NULL REFERENCES ak_orders(id),
  delta integer NOT NULL CHECK(delta<>0), created bigint NOT NULL, PRIMARY KEY(event,account)
);
CREATE TABLE IF NOT EXISTS ak_transfers (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES ak_orders(id), member text NOT NULL,
  role text NOT NULL, amount integer NOT NULL CHECK(amount>0), phone text NOT NULL,
  network text NOT NULL, status text NOT NULL, due bigint NOT NULL,
  updated bigint NOT NULL, UNIQUE(order_id,role)
);
CREATE INDEX IF NOT EXISTS ak_due ON ak_transfers(status,due);
CREATE TABLE IF NOT EXISTS ak_licenses (
  id text PRIMARY KEY, order_id text NOT NULL UNIQUE REFERENCES ak_orders(id),
  revoked integer NOT NULL DEFAULT 0, issued bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_disputes (
  order_id text PRIMARY KEY REFERENCES ak_orders(id), reason text NOT NULL,
  status text NOT NULL DEFAULT 'open', created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_reviews (
  id text PRIMARY KEY, reviewer text NOT NULL, action text NOT NULL,
  subject text NOT NULL, reason text NOT NULL, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_statements (
  reference text PRIMARY KEY, kind text NOT NULL,
  amount integer NOT NULL CHECK(amount>0), recorded bigint NOT NULL
);
-- Vault end
COMMIT;
