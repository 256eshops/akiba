import { WorkOS } from "@workos-inc/node";
import { stringifySetCookie } from "cookie";

import { appOrigin as authOrigin } from "./app-origin.mjs";
export { authOrigin };

let client;
export function authIssues() {
  const issues = [];
  if (!authOrigin())
    issues.push("APP_URL must be the site's HTTPS origin without a path.");
  if (!process.env.WORKOS_CLIENT_ID?.trim())
    issues.push("WORKOS_CLIENT_ID is missing.");
  if (!process.env.WORKOS_API_KEY?.trim())
    issues.push("WORKOS_API_KEY is missing.");
  const password = process.env.WORKOS_COOKIE_PASSWORD?.trim();
  if (!password) issues.push("WORKOS_COOKIE_PASSWORD is missing.");
  else if (password.length < 32)
    issues.push("WORKOS_COOKIE_PASSWORD must be at least 32 characters.");
  return issues;
}

export function authKit() {
  if (authIssues().length) return null;
  client ??= new WorkOS(process.env.WORKOS_API_KEY.trim(), {
    clientId: process.env.WORKOS_CLIENT_ID.trim(),
  });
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
