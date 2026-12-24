BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Referral tables
CREATE TABLE IF NOT EXISTS ak_referral_visits (
  product text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  affiliate text NOT NULL REFERENCES ak_wallets(member),
  browser text NOT NULL,
  visited bigint NOT NULL,
  PRIMARY KEY(product,affiliate,browser)
);
CREATE INDEX IF NOT EXISTS ak_visit_return ON ak_referral_visits(product,browser,visited DESC);
CREATE INDEX IF NOT EXISTS ak_visit_promoter ON ak_referral_visits(affiliate,product);
CREATE INDEX IF NOT EXISTS ak_member_transfers ON ak_transfers(member,role,order_id);
CREATE INDEX IF NOT EXISTS ak_referred_sales ON ak_orders(affiliate,paid);
-- End referral tables
ALTER TABLE ak_referral_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ak_referral_visits FROM PUBLIC, anon, authenticated;
COMMIT;
