import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { auth, publicConfig } from "./config.mjs";

// For public API calls from getServerSideProps or API routes only.
// Private data stays in lib/db.js behind the application's WorkOS checks.
export function createClient() {
  const { url, key } = publicConfig();
  return createSupabaseClient(url, key, { auth });
}
