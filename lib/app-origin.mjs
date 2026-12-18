// Only use configured domains for redirects. A request's Host header is untrusted.
export function appOrigin(env = process.env) {
  let value = env.APP_URL?.trim();
  if (!value && env.VERCEL) {
    const production = env.VERCEL_ENV === "production";
    value = (production && env.VERCEL_PROJECT_PRODUCTION_URL) || env.VERCEL_URL;
  }
  if (!value) return env.VERCEL ? null : "http://localhost:3000";

  if (!value.includes("://")) value = "https://" + value;
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    return null;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (local && !env.VERCEL && ["http:", "https:"].includes(url.protocol))
    return url.origin;
  if (local || url.protocol !== "https:" || !url.hostname.includes("."))
    return null;
  return url.origin;
}
