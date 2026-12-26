import { storeReturnPath } from "../../../lib/return-path.mjs";
import { databaseUrl } from "../../../lib/database-config.mjs";
import { randomUUID } from "node:crypto";
import { digest, query } from "../../../lib/db";
import { startSession } from "../../../lib/sessions";
import {
  authenticateSession,
  authKit,
  authIssues,
  authOrigin,
  authCookie,
} from "../../../lib/workos";

function destination({ next, product }) {
  const id =
    typeof product === "string" && /^[a-f0-9-]{36}$/.test(product)
      ? product
      : "";
  if (storeReturnPath(next)) return next;
  if (
    typeof next === "string" &&
    /^\/events(?:\/(?:new|manage|tickets(?:\/[a-f0-9-]{36})?|[a-f0-9-]{36}(?:\/(?:edit|manage|door))?))?$/.test(
      next,
    )
  )
    return next;
  if (next === "/checkout") return "/checkout" + (id ? "?id=" + id : "");
  return id ? "/l/" + id : "/account";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.query.flow === "register") {
    if (req.method !== "POST") return res.status(405).end();
    if (
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    )
      return res.status(403).end();
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (
      !name ||
      name.length > 100 ||
      /[\x00-\x1F]/.test(name) ||
      req.body.accept !== "yes"
    )
      return res.status(400).send("Enter your name and accept the terms.");
    const [record] = await query(
      "DELETE FROM ak_registrations WHERE token=$1 AND expires>$2 RETURNING *",
      digest(req.cookies.registration || ""),
      Date.now(),
    );
    if (!record) return res.redirect(303, "/signup?expired=1");
    const auth = await authenticateSession(record.sealed);
    if (
      !auth?.authenticated ||
      !auth.user.emailVerified ||
      auth.user.email.toLowerCase() !== record.email
    )
      return res.redirect(303, "/signup?expired=1");
    if (
      !(await startSession(
        req,
        res,
        auth,
        auth.sealedSession || record.sealed,
        name,
      ))
    )
      return res.status(409).send("This email is linked to another account.");
    return res.redirect(303, record.destination);
  }
  if (req.method !== "GET") return res.status(405).end();
  const { flow, code, state } = req.query;
  if (!["login", "signup", "callback"].includes(flow))
    return res.status(404).end();
  const issues = authIssues();
  if (process.env.VERCEL && !databaseUrl())
    issues.push(
      "SUPABASE_DB_URL is missing. Alternatively, connect Supabase via POSTGRES_URL or set DATABASE_URL.",
    );
  if (issues.length) {
    // Only fixed validation messages are safe to show or log here.
    console.error("Sign-in configuration", issues);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(503).send(`<!doctype html>
      <html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Sign-in unavailable | AKIBA</title>
      <style>body{background:#fdfbf7;color:#103f2e}a{color:#096343}strong{font-size:1.5rem;letter-spacing:.04em}img{vertical-align:middle;margin-right:.4rem}</style>
      <main style="font:1rem/1.6 system-ui;max-width:34rem;margin:8vh auto;padding:1rem;overflow-wrap:anywhere">
        <strong><img src="/images/akiba.svg" width="30" height="34" alt="">AKIBA</strong><h1>Sign-in unavailable</h1>
        <ul>${issues.map((message) => "<li>" + message + "</li>").join("")}</ul>
        <p>Site owners can update the settings for this deployment and redeploy.</p>
        <a href="/">Return home</a>
      </main></html>`);
  }
  const kit = authKit();
  if (flow !== "callback") {
    // Begin on the same host that will receive the host-only PKCE cookie.
    const origin = authOrigin();
    if (
      process.env.VERCEL_ENV === "production" &&
      origin === "https://akiba.agents256.com" &&
      !["akiba.agents256.com", "akiba.agents256.com:443"].includes(
        req.headers.host?.toLowerCase(),
      )
    ) {
      const params = new URLSearchParams();
      for (const key of ["next", "product"])
        if (typeof req.query[key] === "string") params.set(key, req.query[key]);
      return res.redirect(
        303,
        origin +
          (flow === "signup" ? "/api/auth/signup" : "/login") +
          (params.size ? "?" + params : ""),
      );
    }
    const pkce = await kit.getAuthorizationUrlWithPKCE({
      provider: "authkit",
      redirectUri: origin + "/api/auth/callback",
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
  // A verified identity alone is not an AKIBA registration.
  const email = auth.user.email.toLowerCase();
  const [known] = await query(
    "SELECT id FROM members WHERE workos_id=$1 OR email=$2",
    auth.user.id,
    email,
  );
  if (!known) {
    const token = randomUUID();
    await query(
      "DELETE FROM ak_registrations WHERE expires<=$1 OR token=$2",
      Date.now(),
      digest(req.cookies.registration || ""),
    );
    await query(
      "INSERT INTO ak_registrations VALUES($1,$2,$3,$4,$5)",
      digest(token),
      email,
      auth.sealedSession || sealedSession,
      pending.destination,
      Date.now() + 600000,
    );
    res.setHeader("Set-Cookie", [
      authCookie("auth_flow", "", 0),
      authCookie("registration", token, 600),
    ]);
    return res.redirect(303, "/signup?finish=1");
  }
  if (
    !(await startSession(req, res, auth, auth.sealedSession || sealedSession))
  )
    return res
      .status(409)
      .send("This email is linked to another WorkOS account.");
  return res.redirect(303, pending.destination);
}
