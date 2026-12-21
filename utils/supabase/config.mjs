// Keep direct references so Next can inline only these public settings.
export function publicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))
    throw Error("Set NEXT_PUBLIC_SUPABASE_URL to the Supabase project URL.");
  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
    throw Error(
      "Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to a publishable key.",
    );
  return { url, key };
}

// WorkOS owns identity. Never consume login callback parameters or persist
// another session alongside the application's HttpOnly session cookie.
export const auth = {
  autoRefreshToken: false,
  detectSessionInUrl: false,
  persistSession: false,
};
