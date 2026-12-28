BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Private profile tables
CREATE TABLE IF NOT EXISTS ak_vendor_profiles (
  member text PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  details text NOT NULL, portrait text, document text,
  application text UNIQUE REFERENCES ak_vendor_applications(id),
  version integer NOT NULL DEFAULT 1, updated bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_learner_profiles (
  member text PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  name text NOT NULL, country text NOT NULL, institution text NOT NULL,
  goal text NOT NULL, updated bigint NOT NULL
);
-- End private profile tables
ALTER TABLE ak_vendor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_learner_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ak_vendor_profiles,ak_learner_profiles FROM PUBLIC, anon, authenticated;
COMMIT;
