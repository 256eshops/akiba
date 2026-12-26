BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Vendor tables
CREATE TABLE IF NOT EXISTS ak_registrations (
  token text PRIMARY KEY, email text NOT NULL, sealed text NOT NULL,
  destination text NOT NULL, expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ak_registration_expiry ON ak_registrations(expires);
CREATE TABLE IF NOT EXISTS ak_customers (
  member text PRIMARY KEY REFERENCES members(id), full_name text NOT NULL,
  accepted bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_vendor_applications (
  id text PRIMARY KEY, member text NOT NULL REFERENCES members(id),
  email text NOT NULL, legal_name text NOT NULL, business text NOT NULL,
  registration text NOT NULL, country text NOT NULL, city text NOT NULL,
  phone text NOT NULL, goods text NOT NULL, beneficiary text NOT NULL,
  wallet_phone text NOT NULL, submitted bigint NOT NULL,
  state text NOT NULL CHECK (state IN ('pending','approved','rejected','suspended')),
  reviewer text REFERENCES members(id), reviewed bigint, evidence text, note text,
  CHECK (reviewer IS NULL OR reviewer<>member),
  CHECK (state='pending' OR (reviewer IS NOT NULL AND reviewed IS NOT NULL)),
  CHECK (state<>'approved' OR (evidence IS NOT NULL AND length(evidence)>=4))
);
CREATE UNIQUE INDEX IF NOT EXISTS ak_one_active_vendor ON ak_vendor_applications(member) WHERE state<>'rejected';
CREATE INDEX IF NOT EXISTS ak_vendor_queue ON ak_vendor_applications(state,submitted);
CREATE TABLE IF NOT EXISTS ak_listing_history (
  id text PRIMARY KEY, product text NOT NULL REFERENCES products(id),
  actor text NOT NULL REFERENCES members(id), action text NOT NULL, created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ak_listing_actor ON ak_listing_history(product,created);
CREATE TABLE IF NOT EXISTS ak_reports (
  ticket text PRIMARY KEY REFERENCES ak_support_requests(id),
  kind text NOT NULL CHECK(kind IN ('event','product')), listing text NOT NULL,
  vendor text NOT NULL REFERENCES members(id), title text NOT NULL,
  publisher text, order_ref text
);
CREATE INDEX IF NOT EXISTS ak_report_vendor ON ak_reports(vendor);
-- End vendor tables
ALTER TABLE ak_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_vendor_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_listing_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ak_registrations,ak_customers,ak_vendor_applications,ak_listing_history,ak_reports FROM PUBLIC, anon, authenticated;
COMMIT;
