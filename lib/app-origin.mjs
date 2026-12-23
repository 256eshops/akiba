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

// A custom-domain page must not send a social crawler to a protected
// deployment alias. Only recognize AKIBA's exact public host, never reflect
// arbitrary Host values or use them to construct authentication redirects.
export function shareOrigin(headers, env = process.env) {
  const domain = "akiba.agents256.com";
  const hosts = [headers.host, headers["x-forwarded-host"]];
  if (
    hosts.some(
      (host) =>
        typeof host === "string" &&
        [domain, domain + ":443"].includes(host.toLowerCase()),
    )
  ) {
    return "https://" + domain;
  }
  return appOrigin(env);
}

// AKIBA's production AuthKit callback is registered on the custom domain.
// Never build a callback URL from request headers.
export function authOrigin(env = process.env) {
  const origin = appOrigin(env);
  return env.VERCEL_ENV === "production" &&
    origin === "https://akibaug.vercel.app"
    ? "https://akiba.agents256.com"
    : origin;
}
