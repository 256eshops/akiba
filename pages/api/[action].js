import { startSession } from "../../lib/sessions";
import { randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { accountAction, password, reset, validEmail } from "../../lib/actions";
import { paymentAction } from "../../lib/payments";
import { changeCart } from "../../lib/catalog";
export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };
import { query, member, digest, guest } from "../../lib/db";

const derive = promisify(scrypt);
export default async function handler(req, res) {
  const { action } = req.query;
  const fail = (msg, status = 400) => res.status(status).send(msg);
  const go = (url) => res.redirect(303, url);
  if (action !== "complete") {
    if (req.method !== "POST") return fail("POST required", 405);
    if (
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    )
      return fail("Invalid origin", 403);
  }
  const user = await member(req);
  const field = (k) =>
    typeof req.body?.[k] === "string" ? req.body[k].trim() : "";
  const ctx = { req, res, action, user, field, go, fail };
  if (["add", "quantity", "coupon", "remove"].includes(action))
    return changeCart(ctx);
  if (action === "reset") return reset(ctx);
  if (action === "recover") return password(ctx);
  const email = field("email").toLowerCase();
  if (
    !user &&
    ["buy", "pay", "complete", "archive", "unarchive", "delete"].includes(
      action,
    )
  ) {
    let visitor = await guest(req);
    if (action === "pay" || action === "buy") {
      if (!validEmail(email)) return fail("Enter a valid email address");
      if (visitor && visitor.email !== email)
        return fail("Sign in or use the email from your previous purchase");
      if (!visitor) {
        const token = randomUUID();
        visitor = { id: randomUUID(), email, guest: true };
        await query(
          "INSERT INTO guests VALUES($1,$2,$3,$4)",
          visitor.id,
          email,
          digest(token),
          Date.now() + 2592000000,
        );
        res.setHeader(
          "Set-Cookie",
          "guest=" +
            token +
            "; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000" +
            (process.env.VERCEL ? "; Secure" : ""),
        );
      }
    }
    if (!visitor) return go("/login");
    ctx.user = visitor;
    return ["buy", "pay", "complete"].includes(action)
      ? paymentAction(ctx)
      : accountAction(ctx);
  }
  if (["login", "signup", "subscribe"].includes(action)) {
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254)
      return fail("Enter a valid email");
    if (action === "subscribe") {
      await query(
        "INSERT INTO subscribers VALUES($1) ON CONFLICT DO NOTHING",
        email,
      );
      return res.send("Subscribed");
    }
    const password = req.body.password;
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 256
    )
      return fail("Use 8 to 256 characters");
    let id = randomUUID();
    if (action === "signup") {
      const hash = (await derive(password, id, 64)).toString("hex");
      if (
        !(
          await query(
            "INSERT INTO members VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
            id,
            email,
            hash,
          )
        ).length
      )
        return fail("Account already exists", 409);
    } else {
      const [account] = await query(
        "SELECT * FROM members WHERE email=$1",
        email,
      );
      const hash = await derive(password, account?.id || id, 64);
      if (!account || !timingSafeEqual(hash, Buffer.from(account.hash, "hex")))
        return fail("Invalid login", 401);
      id = account.id;
    }
    await startSession(req, res, id, email);
    if (field("next") === "/checkout")
      return go(
        "/checkout" +
          (field("product")
            ? "?id=" + encodeURIComponent(field("product"))
            : ""),
      );
    const next = field("product");
    return go(/^[a-f0-9-]{36}$/.test(next) ? "/l/" + next : "/dashboard");
  }
  if (!user) return go("/login");
  if (action === "logout") {
    await query(
      "DELETE FROM sessions WHERE token=$1",
      digest(req.cookies.session),
    );
    res.setHeader("Set-Cookie", "session=; Path=/; Max-Age=0");
    return go("/");
  }
  if (
    ["buy", "pay", "connect", "complete", "portal", "refund"].includes(action)
  )
    return paymentAction(ctx);
  return accountAction(ctx);
}
