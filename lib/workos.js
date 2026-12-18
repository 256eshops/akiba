import { WorkOS } from "@workos-inc/node";
import { stringifySetCookie } from "cookie";

let client;
export function authOrigin() {
  const origin =
    process.env.APP_URL || (process.env.VERCEL ? "" : "http://localhost:3000");
  if (!origin || !URL.canParse(origin)) return null;
  const url = new URL(origin);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      !process.env.VERCEL &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    return null;
  return url.origin;
}

export function authKit() {
  const { WORKOS_API_KEY, WORKOS_CLIENT_ID, WORKOS_COOKIE_PASSWORD } =
    process.env;
  if (
    !WORKOS_API_KEY ||
    !WORKOS_CLIENT_ID ||
    !(WORKOS_COOKIE_PASSWORD?.length >= 32) ||
    !authOrigin()
  )
    return null;
  client ??= new WorkOS(WORKOS_API_KEY, { clientId: WORKOS_CLIENT_ID });
  return client.userManagement;
}

export function authCookie(name, value, maxAge) {
  return stringifySetCookie({
    name,
    value,
    maxAge,
    path: "/",
    secure: authOrigin()?.startsWith("https:") || !!process.env.VERCEL,
    httpOnly: true,
    sameSite: "lax",
  });
}

export async function authenticateSession(sessionData) {
  const kit = authKit();
  if (!kit) return null;
  const session = kit.loadSealedSession({
    sessionData,
    cookiePassword: process.env.WORKOS_COOKIE_PASSWORD,
  });
  const auth = await session.authenticate();
  return auth.reason === "invalid_jwt" ? session.refresh() : auth;
}
