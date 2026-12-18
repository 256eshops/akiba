import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { authenticateSession } from "./workos";

let local, pool;
const remote = () => process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;

function postgres() {
  if (!pool) {
    const url = new URL(remote());
    // Keep certificate verification enabled even with a copied sslmode=require URL.
    for (const key of ["sslmode", "sslcert", "sslkey", "sslrootcert"])
      url.searchParams.delete(key);
    pool = new Pool({
      connectionString: url.href,
      ssl: {
        rejectUnauthorized: true,
        ca: process.env.SUPABASE_CA_CERT?.replaceAll("\\n", "\n"),
      },
      max: 3,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
    });
    pool.on("error", () => console.error("Idle database connection closed"));
  }
  return pool;
}

export async function query(sql, ...args) {
  if (remote()) {
    const client = await postgres().connect();
    try {
      // Supavisor transaction pooling can assign a different backend on every commit.
      await client.query("BEGIN; SET LOCAL search_path TO akiba, pg_catalog");
      const result = await client.query(sql, args);
      await client.query("COMMIT");
      return result.rows;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  await initialize();
  const values = [];
  const stmt = local.prepare(
    sql.replace(/\$(\d+)/g, (_, i) => {
      values.push(args[i - 1]);
      return "?";
    }),
  );
  return stmt.all(...values);
}

export const digest = (s) => createHash("sha256").update(s).digest("hex");

export async function initialize() {
  if (remote() || local) return;
  if (process.env.VERCEL) throw Error("Configure SUPABASE_DB_URL");
  const { DatabaseSync } = await import("node:sqlite");
  if (local) return;
  const db = new DatabaseSync(process.env.SQLITE_FILE || "akiba.sqlite");
  const migration = readFileSync(
    join(process.cwd(), "supabase/migrations/20260601000000_akiba.sql"),
    "utf8",
  );
  try {
    db.exec("BEGIN IMMEDIATE");
    db.exec(
      migration.split("-- Shared tables")[1].split("-- Shared indexes")[0],
    );
    if (
      !db
        .prepare("PRAGMA table_info(members)")
        .all()
        .some((c) => c.name === "workos_id")
    )
      db.exec("ALTER TABLE members ADD COLUMN workos_id text");
    db.exec(migration.split("-- Shared indexes")[1].split("COMMIT;")[0]);
    db.exec(
      "INSERT INTO receipts SELECT 'legacy-' || member || '-' || product,member,product,1,'',amount,0,0,created,'paid','','','',0,'' FROM orders WHERE true ON CONFLICT DO NOTHING",
    );
    db.exec("COMMIT");
    local = db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export async function member(req) {
  if (!req.cookies.session) return null;
  const token = digest(req.cookies.session);
  const [row] = await query(
    "SELECT id,email,workos_id,sealed,session_id FROM members JOIN auth_sessions ON member=id WHERE token=$1 AND expires>$2",
    token,
    Date.now(),
  );
  if (!row) return null;
  const auth = await authenticateSession(row.sealed);
  if (
    !auth?.authenticated ||
    !auth.user.emailVerified ||
    auth.user.id !== row.workos_id ||
    auth.sessionId !== row.session_id ||
    auth.user.email.toLowerCase() !== row.email
  )
    return null;
  if (auth.sealedSession)
    await query(
      "UPDATE auth_sessions SET sealed=$1 WHERE token=$2 AND sealed=$3",
      auth.sealedSession,
      token,
      row.sealed,
    );
  return { id: row.id, email: row.email };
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
