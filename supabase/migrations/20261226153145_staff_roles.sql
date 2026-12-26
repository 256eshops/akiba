BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Staff tables
CREATE TABLE IF NOT EXISTS ak_staff_access (
  member text PRIMARY KEY REFERENCES members(id),
  identity_id text NOT NULL UNIQUE,
  superadmin integer NOT NULL DEFAULT 0 CHECK(superadmin IN (0,1)),
  admin integer NOT NULL DEFAULT 0 CHECK(admin IN (0,1)),
  vendors integer NOT NULL DEFAULT 0 CHECK(vendors IN (0,1)),
  support integer NOT NULL DEFAULT 0 CHECK(support IN (0,1)),
  payments integer NOT NULL DEFAULT 0 CHECK(payments IN (0,1)),
  catalog integer NOT NULL DEFAULT 0 CHECK(catalog IN (0,1)),
  version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
CREATE UNIQUE INDEX IF NOT EXISTS ak_staff_owner ON ak_staff_access(superadmin) WHERE superadmin=1;
CREATE TABLE IF NOT EXISTS ak_staff_log (
  id text PRIMARY KEY,
  actor text REFERENCES members(id),
  target text NOT NULL REFERENCES members(id),
  before_roles text NOT NULL,
  after_roles text NOT NULL,
  reason text NOT NULL,
  created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ak_staff_changes ON ak_staff_log(created DESC);
-- End staff tables
ALTER TABLE ak_staff_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_staff_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ak_staff_access,ak_staff_log FROM PUBLIC,anon,authenticated;
COMMIT;
