import { createBrowserClient } from "@supabase/ssr";
import { auth, publicConfig } from "./config.mjs";

export function createClient() {
  const { url, key } = publicConfig();
  return createBrowserClient(url, key, { auth });
}
