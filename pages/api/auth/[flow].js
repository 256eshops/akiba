import { randomUUID } from "node:crypto";
import { digest, query } from "../../../lib/db";
import { startSession } from "../../../lib/sessions";
import {
  authenticateSession,
  authKit,
  authOrigin,
  authCookie,
} from "../../../lib/workos";

function destination({ next, product }) {
  const id =
    typeof product === "string" && /^[a-f0-9-]{36}$/.test(product)
      ? product
      : "";
  if (next === "/checkout") return "/checkout" + (id ? "?id=" + id : "");
  return id ? "/l/" + id : "/dashboard";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "GET") return res.status(405).end();
  const { flow, code, state } = req.query;
  if (!["login", "signup", "callback"].includes(flow))
    return res.status(404).end();
  const kit = authKit();
  if (!kit)
    return res
      .status(503)
      .send(
        "WorkOS sign-in is not configured. Check APP_URL, WORKOS_CLIENT_ID, WORKOS_API_KEY and WORKOS_COOKIE_PASSWORD.",
      );
  if (
    process.env.VERCEL &&
    !process.env.SUPABASE_DB_URL &&
    !process.env.DATABASE_URL
  )
    return res.status(503).send("Configure SUPABASE_DB_URL to enable sign-in.");
  if (flow !== "callback") {
    const pkce = await kit.getAuthorizationUrlWithPKCE({
      provider: "authkit",
      redirectUri: authOrigin() + "/api/auth/callback",
      screenHint: flow === "signup" ? "sign-up" : "sign-in",
    });
    const token = randomUUID();
    await query("DELETE FROM auth_flows WHERE expires<=$1", Date.now());
    await query(
      "INSERT INTO auth_flows(token,state,verifier,destination,expires) VALUES($1,$2,$3,$4,$5)",
      digest(token),
      pkce.state,
      pkce.codeVerifier,
      destination(req.query),
      Date.now() + 600000,
    );
    res.setHeader("Set-Cookie", authCookie("auth_flow", token, 600));
    return res.redirect(303, pkce.url);
  }
  res.setHeader("Set-Cookie", authCookie("auth_flow", "", 0));
  const invalid = () =>
    res
      .status(400)
      .send("Sign-in expired or was cancelled. Please sign in again.");
  if (
    !req.cookies.auth_flow ||
    typeof state !== "string" ||
    typeof code !== "string" ||
    !code
  )
    return invalid();
  const [pending] = await query(
    "DELETE FROM auth_flows WHERE token=$1 AND state=$2 AND expires>$3 RETURNING verifier,destination",
    digest(req.cookies.auth_flow),
    state,
    Date.now(),
  );
  if (!pending) return invalid();
  let sealedSession, auth;
  try {
    ({ sealedSession } = await kit.authenticateWithCode({
      code,
      codeVerifier: pending.verifier,
      session: {
        sealSession: true,
        cookiePassword: process.env.WORKOS_COOKIE_PASSWORD,
      },
    }));
    auth = await authenticateSession(sealedSession);
  } catch {
    return res
      .status(502)
      .send("Unable to complete WorkOS sign-in. Please try again.");
  }
  if (!auth?.authenticated || !auth.user.emailVerified)
    return res
      .status(403)
      .send("Verify your email with WorkOS before signing in.");
  if (
    !(await startSession(req, res, auth, auth.sealedSession || sealedSession))
  )
    return res
      .status(409)
      .send("This email is linked to another WorkOS account.");
  return res.redirect(303, pending.destination);
}
