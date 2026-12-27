BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Scholar tables
CREATE TABLE IF NOT EXISTS ak_sc_courses (
  id text PRIMARY KEY, owner text NOT NULL REFERENCES members(id),
  draft text NOT NULL, revision integer NOT NULL DEFAULT 1,
  edition text, accepting integer NOT NULL DEFAULT 0 CHECK(accepting IN (0,1)),
  blocked integer NOT NULL DEFAULT 0 CHECK(blocked IN (0,1)), updated bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ak_sc_owner ON ak_sc_courses(owner,updated DESC);
CREATE INDEX IF NOT EXISTS ak_sc_catalog ON ak_sc_courses(accepting,blocked,updated DESC);
-- Enrollments reference an immutable syllabus. Revising a quiz cannot change a past grade.
CREATE TABLE IF NOT EXISTS ak_sc_editions (
  id text PRIMARY KEY, course text NOT NULL REFERENCES ak_sc_courses(id),
  syllabus text NOT NULL, search_text text NOT NULL, revision integer NOT NULL, created bigint NOT NULL,
  UNIQUE(course,id)
);
CREATE TABLE IF NOT EXISTS ak_sc_enrollments (
  course text NOT NULL, learner text NOT NULL REFERENCES members(id),
  edition text NOT NULL, name text NOT NULL, started bigint NOT NULL,
  needs_review integer NOT NULL DEFAULT 0 CHECK(needs_review IN (0,1)),
  progress text NOT NULL DEFAULT '{}', completed bigint, certificate text UNIQUE,
  PRIMARY KEY(course,learner), FOREIGN KEY(course,edition) REFERENCES ak_sc_editions(course,id)
);
CREATE INDEX IF NOT EXISTS ak_sc_learning ON ak_sc_enrollments(learner,started DESC);
CREATE INDEX IF NOT EXISTS ak_sc_gradebook ON ak_sc_enrollments(course,needs_review,started DESC);
CREATE TABLE IF NOT EXISTS ak_sc_files (
  id text PRIMARY KEY, course text NOT NULL REFERENCES ak_sc_courses(id),
  owner text NOT NULL REFERENCES members(id), purpose text NOT NULL, filename text NOT NULL,
  mime text NOT NULL, bytes integer NOT NULL, ready integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ak_sc_course_files ON ak_sc_files(course,owner);
CREATE TABLE IF NOT EXISTS ak_sc_parts (
  file_id text NOT NULL REFERENCES ak_sc_files(id) ON DELETE CASCADE,
  part integer NOT NULL, content text NOT NULL, PRIMARY KEY(file_id,part)
);
CREATE TABLE IF NOT EXISTS ak_sc_reviews (
  id text PRIMARY KEY, course text NOT NULL REFERENCES ak_sc_courses(id),
  actor text NOT NULL REFERENCES members(id), blocked integer NOT NULL, reason text NOT NULL, created bigint NOT NULL
);
-- End scholar tables
ALTER TABLE ak_sc_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_sc_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_sc_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_sc_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_sc_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ak_sc_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ak_sc_courses, ak_sc_editions, ak_sc_enrollments, ak_sc_files, ak_sc_parts, ak_sc_reviews FROM PUBLIC, anon, authenticated;
COMMIT;
