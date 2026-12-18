BEGIN;
CREATE SCHEMA IF NOT EXISTS akiba;
REVOKE ALL ON SCHEMA akiba FROM PUBLIC;
SET LOCAL search_path TO akiba, pg_catalog;

-- Shared tables
CREATE TABLE IF NOT EXISTS members (
  id text primary key,
  email text unique not null,
  workos_id text
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token text primary key,
  member text not null references members(id),
  expires bigint not null,
  sealed text not null,
  session_id text not null
);

CREATE TABLE IF NOT EXISTS auth_flows (
  token text primary key,
  state text not null,
  verifier text not null,
  destination text not null,
  expires bigint not null
);

CREATE TABLE IF NOT EXISTS products (
  id text primary key,
  owner text,
  title text,
  description text,
  price integer,
  body text,
  published integer,
  created bigint
);

CREATE TABLE IF NOT EXISTS orders (
  member text,
  product text,
  amount integer,
  created bigint,
  primary key(member,product)
);

CREATE TABLE IF NOT EXISTS subscribers (
  email text primary key
);

CREATE TABLE IF NOT EXISTS profiles (
  owner text primary key,
  name text,
  bio text,
  website text,
  social text
);

CREATE TABLE IF NOT EXISTS destinations (
  owner text primary key,
  account text unique
);

CREATE TABLE IF NOT EXISTS details (
  product text primary key,
  kind text,
  category text,
  variants text,
  cover text
);

CREATE TABLE IF NOT EXISTS files (
  product text primary key,
  name text,
  content text
);

CREATE TABLE IF NOT EXISTS cart (
  cart_id text,
  product text,
  variant text,
  qty integer,
  code text,
  referrer text,
  primary key(cart_id,product,variant)
);

CREATE TABLE IF NOT EXISTS discounts (
  owner text,
  code text,
  percent integer,
  primary key(owner,code)
);

CREATE TABLE IF NOT EXISTS upsells (
  owner text,
  product text primary key,
  offer text
);

CREATE TABLE IF NOT EXISTS intents (
  id text primary key,
  buyer text,
  items text,
  created bigint
);

CREATE TABLE IF NOT EXISTS receipts (
  id text primary key,
  buyer text,
  product text,
  qty integer,
  variant text,
  amount integer,
  fee integer,
  tax integer,
  created bigint,
  state text,
  payment text,
  subscription text,
  customer text,
  archived integer,
  referrer text
);

CREATE TABLE IF NOT EXISTS saved (
  member text,
  product text,
  primary key(member,product)
);

CREATE TABLE IF NOT EXISTS follows (
  owner text,
  member text,
  created bigint,
  primary key(owner,member)
);

CREATE TABLE IF NOT EXISTS grants (
  contact text primary key,
  member text
);

CREATE TABLE IF NOT EXISTS contacts (
  id text primary key,
  owner text,
  kind text,
  email text,
  role text,
  unique(owner,kind,email)
);

CREATE TABLE IF NOT EXISTS messages (
  id text primary key,
  owner text,
  kind text,
  subject text,
  body text,
  created bigint
);

CREATE TABLE IF NOT EXISTS mail_preferences (
  owner text,
  member text,
  token text unique,
  primary key(owner,member)
);

CREATE TABLE IF NOT EXISTS outbox (
  id text primary key,
  message text,
  member text,
  state text,
  unique(message,member)
);

CREATE TABLE IF NOT EXISTS inbox (
  message text,
  recipient text,
  created bigint,
  primary key(message,recipient)
);

CREATE TABLE IF NOT EXISTS reports (
  id text primary key,
  owner text,
  product text,
  url text,
  created bigint
);

CREATE TABLE IF NOT EXISTS guests (
  id text primary key,
  email text,
  token text unique,
  expires bigint
);

-- Shared indexes
CREATE UNIQUE INDEX IF NOT EXISTS members_workos ON members(workos_id);
CREATE INDEX IF NOT EXISTS auth_sessions_member ON auth_sessions(member,expires);
CREATE INDEX IF NOT EXISTS auth_flows_expiry ON auth_flows(expires);
CREATE INDEX IF NOT EXISTS receipts_buyer ON receipts(buyer,created);
CREATE INDEX IF NOT EXISTS receipts_product ON receipts(product,created);
CREATE INDEX IF NOT EXISTS products_owner ON products(owner,created);
CREATE INDEX IF NOT EXISTS receipt_subscriptions ON receipts(subscription);

COMMIT;
