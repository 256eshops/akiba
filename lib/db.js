import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";
let local, ready;
export async function query(sql, ...args) {
  if (process.env.DATABASE_URL)
    return neon(process.env.DATABASE_URL).query(sql, args);
  if (process.env.VERCEL) throw Error("Configure DATABASE_URL");
  if (!local) {
    const { DatabaseSync } = await import("node:sqlite");
    local = new DatabaseSync(process.env.SQLITE_FILE || "akiba.sqlite");
  }
  const values = [];
  const stmt = local.prepare(
    sql.replace(/\$(\d+)/g, (_, i) => {
      values.push(args[i - 1]);
      return "?";
    }),
  );
  return stmt.all(...values);
}
async function setup() {
  const tables = [
    "members(id text primary key,email text unique,hash text)",
    "sessions(token text primary key,member text,expires bigint)",
    "products(id text primary key,owner text,title text,description text,price integer,body text,published integer,created bigint)",
    "orders(member text,product text,amount integer,created bigint,primary key(member,product))",
    "subscribers(email text primary key)",
    "profiles(owner text primary key,name text,bio text,website text,social text)",
    "destinations(owner text primary key,account text unique)",
    "details(product text primary key,kind text,category text,variants text,cover text)",
    "files(product text primary key,name text,content text)",
    "cart(cart_id text,product text,variant text,qty integer,code text,referrer text,primary key(cart_id,product,variant))",
    "discounts(owner text,code text,percent integer,primary key(owner,code))",
    "upsells(owner text,product text primary key,offer text)",
    "intents(id text primary key,buyer text,items text,created bigint)",
    "receipts(id text primary key,buyer text,product text,qty integer,variant text,amount integer,fee integer,tax integer,created bigint,state text,payment text,subscription text,customer text,archived integer,referrer text)",
    "saved(member text,product text,primary key(member,product))",
    "follows(owner text,member text,created bigint,primary key(owner,member))",
    "grants(contact text primary key,member text)",
    "contacts(id text primary key,owner text,kind text,email text,role text,unique(owner,kind,email))",
    "messages(id text primary key,owner text,kind text,subject text,body text,created bigint)",
    "mail_preferences(owner text,member text,token text unique,primary key(owner,member))",
    "outbox(id text primary key,message text,member text,state text,unique(message,member))",
    "inbox(message text,recipient text,created bigint,primary key(message,recipient))",
    "reports(id text primary key,owner text,product text,url text,created bigint)",
    "passkeys(id text primary key,member text,key_data text,counter bigint,created bigint)",
    "challenges(id text primary key,member text,challenge text,expires bigint)",
    "guests(id text primary key,email text,token text unique,expires bigint)",
    "resets(token text primary key,member text,expires bigint)",
  ];
  const statements = tables.map((t) => "CREATE TABLE IF NOT EXISTS " + t);
  statements.push(
    "CREATE INDEX IF NOT EXISTS receipts_buyer ON receipts(buyer,created)",
    "CREATE INDEX IF NOT EXISTS receipts_product ON receipts(product,created)",
    "CREATE INDEX IF NOT EXISTS products_owner ON products(owner,created)",
    "CREATE INDEX IF NOT EXISTS receipt_subscriptions ON receipts(subscription)",
    "INSERT INTO receipts SELECT 'legacy-' || member || '-' || product,member,product,1,'',amount,0,0,created,'paid','','','',0,'' FROM orders WHERE true ON CONFLICT DO NOTHING",
  );
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL);
    await sql.transaction(statements.map((statement) => sql.query(statement)));
  } else for (const sql of statements) await query(sql);
}
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export async function initialize() {
  await (ready ??= setup().catch((e) => {
    ready = null;
    throw e;
  }));
}
export async function member(req) {
  await initialize();
  const [user] = await query(
    "SELECT id,email FROM members JOIN sessions ON member=id WHERE token=$1 AND expires>$2",
    digest(req.cookies.session || ""),
    Date.now(),
  );
  return user || null;
}

// Guest access is tied to this browser, never to an unverified email address.
export async function guest(req) {
  if (!req.cookies.guest) return null;
  const [visitor] = await query(
    "SELECT id,email FROM guests WHERE token=$1 AND expires>$2",
    digest(req.cookies.guest),
    Date.now(),
  );
  return visitor ? { ...visitor, guest: true } : null;
}
