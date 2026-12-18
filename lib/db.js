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
  for (const table of [
    "members(id text primary key,email text unique,hash text)",
    "sessions(token text primary key,member text,expires bigint)",
    "products(id text primary key,owner text,title text,description text,price integer,body text,published integer,created bigint)",
    "orders(member text,product text,amount integer,created bigint,primary key(member,product))",
    "subscribers(email text primary key)",
  ])
    await query("CREATE TABLE IF NOT EXISTS " + table);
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

export const record = (buyer, id, amount) =>
  query(
    "INSERT INTO orders VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
    buyer,
    id,
    amount,
    Date.now(),
  );
