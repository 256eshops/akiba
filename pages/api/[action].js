import { randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import Stripe from "stripe";
import { query, member, digest, record } from "../../lib/db";

const derive = promisify(scrypt);
export default async function handler(req, res) {
  const { action } = req.query;
  const fail = (msg, status = 400) => res.status(status).send(msg);
  const go = (url) => res.redirect(303, url);
  const base =
    process.env.APP_URL ||
    (process.env.VERCEL
      ? "https://" + process.env.VERCEL_URL
      : "http://localhost:3000");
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
  const email = field("email").toLowerCase();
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
    const token = randomUUID();
    await query(
      "INSERT INTO sessions VALUES($1,$2,$3)",
      digest(token),
      id,
      Date.now() + 2592000000,
    );
    res.setHeader(
      "Set-Cookie",
      "session=" +
        token +
        "; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000" +
        (process.env.VERCEL ? "; Secure" : ""),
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
  if (action === "save") {
    const id = field("id") || randomUUID();
    const price = Math.round(Number(field("price")) * 100);
    if (
      !field("title") ||
      !field("body") ||
      !field("price") ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 99999999
    )
      return fail("Invalid product");
    const rows = await query(
      "INSERT INTO products VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET title=$3,description=$4,price=$5,body=$6,published=$7 WHERE products.owner=$2 RETURNING id",
      id,
      user.id,
      field("title"),
      field("description"),
      price,
      field("body"),
      field("published") ? 1 : 0,
      Date.now(),
    );
    return rows.length ? go("/products") : fail("Forbidden", 403);
  }
  if (action === "buy") {
    const [p] = await query(
      "SELECT * FROM products WHERE id=$1 AND published=1",
      field("id"),
    );
    if (!p) return fail("Unavailable", 404);
    if (p.owner === user.id) return fail("You own this product");
    if (
      (
        await query(
          "SELECT 1 FROM orders WHERE member=$1 AND product=$2",
          user.id,
          p.id,
        )
      ).length
    )
      return go("/library");
    if (
      !p.price ||
      (!process.env.VERCEL && process.env.DEMO_CHECKOUT === "1")
    ) {
      await record(user.id, p.id, p.price);
      return go("/library");
    }
    if (!process.env.STRIPE_SECRET_KEY)
      return fail("Stripe checkout is not configured", 503);
    const session = await new Stripe(
      process.env.STRIPE_SECRET_KEY,
    ).checkout.sessions.create({
      mode: "payment",
      customer_email: user.email,
      metadata: { app: "akiba", buyer: user.id, product: p.id },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: p.price,
            product_data: { name: p.title },
          },
        },
      ],
      success_url: base + "/api/complete?session={CHECKOUT_SESSION_ID}",
      cancel_url: base + "/l/" + p.id,
    });
    return go(session.url);
  }
  if (
    action === "complete" &&
    req.method === "GET" &&
    process.env.STRIPE_SECRET_KEY
  ) {
    const session = await new Stripe(
      process.env.STRIPE_SECRET_KEY,
    ).checkout.sessions.retrieve(req.query.session);
    if (
      session.metadata?.app !== "akiba" ||
      session.payment_status !== "paid" ||
      session.metadata.buyer !== user.id ||
      !session.metadata.product
    )
      return fail("Unconfirmed payment");
    await record(user.id, session.metadata.product, session.amount_total);
    return go("/library");
  }
  return fail("Unknown action", 404);
}
