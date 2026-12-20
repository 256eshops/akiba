BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Event tables
CREATE TABLE IF NOT EXISTS ak_events (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES members(id),
 title text NOT NULL, organizer text NOT NULL, venue text NOT NULL,
 description text NOT NULL, cover text NOT NULL, contact text NOT NULL,
 starts bigint NOT NULL, ends bigint NOT NULL, opens bigint NOT NULL, closes bigint NOT NULL,
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 100000),
 state text NOT NULL CHECK(state IN ('draft','published','paused','cancelled')),
 created bigint NOT NULL, changed bigint NOT NULL,
 CHECK (starts < ends AND opens < closes AND closes <= ends)
);
CREATE INDEX IF NOT EXISTS ak_event_calendar ON ak_events(state, starts);
CREATE INDEX IF NOT EXISTS ak_event_owner ON ak_events(owner, starts);
CREATE TABLE IF NOT EXISTS ak_ticket_types (
 id text PRIMARY KEY, event_id text NOT NULL REFERENCES ak_events(id),
 name text NOT NULL, price integer NOT NULL CHECK(price = 0 OR price BETWEEN 1000 AND 10000000),
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 100000), UNIQUE(event_id,name)
);
CREATE TABLE IF NOT EXISTS ak_bookings (
 id text PRIMARY KEY, event_id text NOT NULL REFERENCES ak_events(id),
 type_id text NOT NULL REFERENCES ak_ticket_types(id), buyer text NOT NULL REFERENCES members(id),
 names text NOT NULL, qty integer NOT NULL CHECK(qty BETWEEN 1 AND 10),
 amount integer NOT NULL CHECK(amount>=0), request_key text UNIQUE NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','confirmed','failed','cancelled','refunding','refunded','review')),
 created bigint NOT NULL, expires bigint NOT NULL, mode text NOT NULL,
 refund_id text UNIQUE, attempted bigint NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ak_booking_inventory ON ak_bookings(event_id,state,expires);
CREATE INDEX IF NOT EXISTS ak_booking_member ON ak_bookings(buyer,created);
CREATE INDEX IF NOT EXISTS ak_booking_refunds ON ak_bookings(state,attempted);
CREATE TABLE IF NOT EXISTS ak_passes (
 id text PRIMARY KEY, booking text NOT NULL REFERENCES ak_bookings(id),
 attendee text NOT NULL, code text UNIQUE NOT NULL,
 checked bigint, checker text REFERENCES members(id)
);
CREATE INDEX IF NOT EXISTS ak_pass_booking ON ak_passes(booking);
CREATE TABLE IF NOT EXISTS ak_event_staff (
 event_id text NOT NULL REFERENCES ak_events(id), email text NOT NULL, PRIMARY KEY(event_id,email)
);
CREATE TABLE IF NOT EXISTS ak_event_log (
 id text PRIMARY KEY, event_id text NOT NULL REFERENCES ak_events(id),
 actor text NOT NULL, action text NOT NULL, subject text NOT NULL, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ak_ticket_mail (
 booking text NOT NULL REFERENCES ak_bookings(id), kind text NOT NULL,
 attempted bigint NOT NULL DEFAULT 0, sent bigint, PRIMARY KEY(booking,kind)
);
CREATE INDEX IF NOT EXISTS ak_ticket_delivery ON ak_ticket_mail(sent,attempted);
CREATE INDEX IF NOT EXISTS ak_event_polls ON ak_orders(mode,checked,created) WHERE stage='event' AND status='pending';
CREATE INDEX IF NOT EXISTS ak_event_ticket_inventory ON ak_bookings(type_id,state,expires);
CREATE TABLE IF NOT EXISTS ak_event_covers (
 id text PRIMARY KEY, event_id text UNIQUE NOT NULL REFERENCES ak_events(id), content text NOT NULL
);
-- End event tables
COMMIT;
