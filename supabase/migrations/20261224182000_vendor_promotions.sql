BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Promotion tables
CREATE TABLE IF NOT EXISTS ak_promotions (
  id text PRIMARY KEY,
  owner text NOT NULL REFERENCES members(id),
  product text NOT NULL REFERENCES products(id),
  plan text NOT NULL CHECK (plan IN ('weekly','monthly','yearly')),
  amount integer NOT NULL CHECK (amount > 0),
  provider text NOT NULL CHECK (provider IN ('momo','stripe')),
  mode text NOT NULL,
  created bigint NOT NULL,
  paid_until bigint NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('pending','active','ending','ended','failed')),
  subscription text UNIQUE,
  checkout text,
  request_key text UNIQUE NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ak_promotion_open ON ak_promotions(product)
  WHERE status IN ('pending','active','ending');
CREATE INDEX IF NOT EXISTS ak_promotion_seller ON ak_promotions(owner,created);
CREATE INDEX IF NOT EXISTS ak_promotion_expiry ON ak_promotions(paid_until);
-- End promotion tables
ALTER TABLE ak_promotions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ak_promotions FROM PUBLIC, anon, authenticated;
COMMIT;
