import { Client } from "pg";
import { databaseUrl, postgresOptions } from "../lib/database-config.mjs";
import { publicConfig } from "../utils/supabase/config.mjs";

async function check() {
  const { url, key } = publicConfig();
  if (!databaseUrl())
    throw Error("Set POSTGRES_URL or SUPABASE_DB_URL for private data access.");
  const options = postgresOptions();
  const settings = await fetch(new URL("/auth/v1/settings", url), {
    headers: { apikey: key },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!settings?.ok)
    throw Error(
      "Supabase API check failed. Check the URL, publishable key and network.",
    );
  console.log("Supabase API accepted the publishable key.");

  const db = new Client(options);
  let exposed;
  try {
    await db.connect();
    // Check read permissions for each migration without retrieving user rows.
    await db.query(
      "SELECT akiba.ak_listings.store_key FROM akiba.members, akiba.ak_wallets, akiba.ak_events, akiba.active_categories, akiba.ak_listings LIMIT 0",
    );
    const {
      rows: [permissions],
    } = await db.query(
      "SELECT has_schema_privilege('anon', 'akiba', 'USAGE') OR has_schema_privilege('authenticated', 'akiba', 'USAGE') AS exposed",
    );
    exposed = permissions.exposed;
  } catch {
    throw Error(
      "PostgreSQL check failed. Check the pooler URI, TLS, permissions and migrations.",
    );
  } finally {
    await db.end();
  }
  if (exposed) throw Error("Unexpected access to the private akiba schema.");
  console.log(
    "Verified TLS, private schema access and all five migration groups.",
  );
}

check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
