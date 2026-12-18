import Stripe from "stripe";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
test("Public pages, seller, private delivery and buyer", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "akiba-"));
  const port = 3500 + Math.floor(Math.random() * 10000);
  const base = "http://127.0.0.1:" + port;
  const secret = randomUUID();
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        VERCEL: "",
        DATABASE_URL: "",
        STRIPE_SECRET_KEY: secret,
        STRIPE_WEBHOOK_SECRET: secret,
        SQLITE_FILE: join(dir, "test.sqlite"),
        DEMO_CHECKOUT: "1",
      },
    },
  );
  t.after(() => {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await delay(125);
  }
  async function get(path, cookie = "") {
    const r = await fetch(base + path, {
      headers: { cookie },
      redirect: "manual",
    });
    assert.equal(r.status, 200, path);
    return r.text();
  }
  for (const page of [
    "/",
    "/about",
    "/pricing",
    "/features",
    "/privacy",
    "/terms",
    "/dpa",
    "/prohibited",
    "/saas",
    "/small-bets",
    "/hackathon",
    "/sell/3d",
  ])
    assert.match(await get(page), /Start selling/);
  async function post(action, data, cookie = "", status = 303) {
    const r = await fetch(base + "/api/" + action, {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { cookie },
      redirect: "manual",
    });
    assert.equal(r.status, status, action);
    return r.headers.get("set-cookie")?.split(";")[0];
  }
  const account = () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  });
  const seller = account();
  const first = await post("signup", seller);
  await post("logout", {}, first);
  const owner = await post("login", seller);
  const buyer = await post("signup", account());
  const product = {
    title: "Watercolour",
    price: "12.50",
    description: "Portraits",
    body: "Private tutorial",
  };
  await post("save", product, owner);
  const id = (await get("/products", owner)).match(
    /products\/([a-f0-9-]{36})/,
  )[1];
  assert.doesNotMatch(await get("/discover"), /Watercolour/);
  await post("save", { ...product, id, published: "on" }, owner);
  await post("save", { ...product, id }, buyer, 403);
  assert.match(await get("/discover?query=portrait"), /Watercolour/);
  assert.doesNotMatch(await get("/l/" + id, buyer), /Private tutorial/);
  assert.match(await get("/checkout?id=" + id, buyer), /Simulate payment/);
  await post("buy", { id }, buyer);
  assert.match(await get("/library", buyer), /Private tutorial/);
  assert.match(await get("/sales", owner), /12\.50/);

  const buyerId = JSON.parse(
    (await get("/library", buyer)).match(
      /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s,
    )[1],
  ).props.pageProps.user.id;
  const payload = JSON.stringify({
    type: "checkout.session.completed",
    data: {
      object: {
        metadata: { app: "akiba", buyer: buyerId, product: id },
        payment_status: "paid",
        amount_total: 1250,
      },
    },
  });
  const stripe = new Stripe(secret);
  for (const valid of [false, true]) {
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: valid ? secret : randomUUID(),
    });
    const response = await fetch(base + "/api/stripe", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body: payload,
    });
    assert.equal(response.status, valid ? 200 : 400);
  }
  assert.match(await get("/sales", owner), /12\.50/);
});
