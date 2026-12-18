import Stripe from "stripe";
import { DatabaseSync } from "node:sqlite";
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
        RESEND_API_KEY: "",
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

  const props = (html) =>
    JSON.parse(
      html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)[1],
    ).props.pageProps;
  const getProps = async (path, cookie) => props(await get(path, cookie));
  await t.test(
    "Original routes, redirects and signed-in navigation",
    async () => {
      const routes =
        "/blog /help /mcp /features.md /widgets /charge /profile /settings /settings/password /settings/team /settings/advanced /settings/social_connections /affiliates /collaborators /followers /customers /emails /workflows /wishlists /checkout/discounts /checkout/upsells /payouts /payouts/taxes /dashboard/sales /dashboard/churn /dashboard/audience /dashboard/piracy_reports /products/new /cart_items_count /checkout";
      for (const path of routes.split(" ")) await get(path, owner);
      for (const path of [
        "/login",
        "/signup",
        "/checkout",
        "/help/article/13-getting-paid",
        "/blog/p/gumroad-is-open-source",
      ])
        await get(path);
      assert.match(
        await get("/products/" + id + "/edit", owner),
        /Edit product/,
      );
      assert.doesNotMatch(await get("/", owner), />Log in<\/a>/);
      assert.match(await get("/pricing"), /<title[^>]*>Gumroad pricing/);
      for (const [path, expected] of Object.entries({
        "/analytics": "/dashboard/sales",
        "/audience": "/dashboard/audience",
        "/posts": "/emails",
        "/purchases": "/library",
        "/users/sign_in": "/login",
        "/users/sign_up": "/signup",
        "/oauth/login": "/login",
        "/jobs": "/about",
        "/careers": "/about",
        "/gumclaw": "/about",
        "/embed": "/widgets",
        ["/product/" + id]: "/l/" + id,
        ["/products/" + id]: "/l/" + id,
      })) {
        const r = await fetch(base + path, { redirect: "manual" });
        assert.equal(r.status, 301, path);
        assert.equal(r.headers.get("location"), expected, path);
      }
    },
  );
  const db = new DatabaseSync(join(dir, "test.sqlite"));
  t.after(() => db.close());
  const sellerId = (await getProps("/dashboard", owner)).user.id;
  const stripe = new Stripe(secret);
  async function event(type, object, valid = true) {
    const payload = JSON.stringify({
      type,
      created: Math.floor(Date.now() / 1000),
      data: { object },
    });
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
  await t.test(
    "Webhook-first fulfillment, duplicate event and refund",
    async () => {
      const customer = await post("signup", account());
      const recipient = (await getProps("/library", customer)).user.id;
      const order = randomUUID();
      db.prepare("INSERT INTO intents VALUES(?,?,?,?)").run(
        order,
        recipient,
        JSON.stringify([
          { id, owner: sellerId, qty: 1, variant: "", price: 1250, fee: 175 },
        ]),
        Date.now(),
      );
      const session = {
        metadata: { app: "akiba", buyer: recipient, order },
        payment_status: "paid",
        amount_total: 1350,
        total_details: { amount_tax: 100 },
        payment_intent: "pi_test",
      };
      await event("checkout.session.completed", session, false);
      assert.equal((await getProps("/library", customer)).rows.length, 0);
      await event("checkout.session.completed", session);
      await event("checkout.session.completed", session);
      assert.equal((await getProps("/library", customer)).rows.length, 1);
      assert.equal(
        db.prepare("SELECT tax FROM receipts WHERE payment=?").get("pi_test")
          .tax,
        100,
      );
      await event("charge.refunded", {
        refunded: true,
        payment_intent: "pi_test",
      });
      assert.equal((await getProps("/library", customer)).rows.length, 0);
    },
  );
  await t.test(
    "Guest cart, versions, discounts, offers, file access and receipts",
    async () => {
      await post(
        "save",
        {
          ...product,
          title: "Canvas",
          price: "5",
          variants: "Small\nLarge",
          published: "on",
          category: "design",
        },
        owner,
      );
      const second = (await getProps("/products", owner)).rows.find(
        (p) => p.title === "Canvas",
      ).id;
      await post("discount", { code: "TEN", percent: 10 }, owner);
      await post("upsell", { id, offer: second }, owner);
      await post(
        "upload",
        {
          id: second,
          name: "sample.txt",
          content: Buffer.from("a file").toString("base64"),
        },
        owner,
      );
      const cart = await post("add", { id });
      assert.equal((await getProps("/checkout", cart)).offers[0].id, second);
      await post("add", { id: second, variant: "Large", qty: 2 }, cart);
      await post("coupon", { code: "ten" }, cart);
      assert.equal(
        JSON.parse(await get("/cart_items_count", cart)).cart_items_count,
        2,
      );
      const consumer = await post(
        "signup",
        { ...account(), next: "/checkout" },
        cart,
      );
      assert.match(await get("/checkout", consumer), /20.25/);
      const download = "/api/download?id=" + second;
      assert.equal(
        (await fetch(base + download, { headers: { cookie: consumer } }))
          .status,
        404,
      );
      await post(
        "message",
        { kind: "workflows", subject: "Welcome", body: "Thanks!" },
        owner,
      );
      await post("pay", {}, consumer);
      assert.equal(await get(download, consumer), "a file");
      assert.equal((await getProps("/checkout", consumer)).rows.length, 0);
      const library = await getProps("/library", consumer);
      assert.equal(library.rows.length, 2);
      assert.equal(library.messages[0].subject, "Welcome");
      const purchase = library.rows.find((r) => r.id === second);
      assert.equal(purchase.price, 900);
      assert.equal(purchase.qty, 2);
      await post("archive", { id: purchase.receipt }, consumer);
      assert.equal(
        (await getProps("/library?archived=1", consumer)).rows.length,
        1,
      );
      await post("unarchive", { id: purchase.receipt }, consumer);
      await post("refund", { id: purchase.receipt }, owner);
      assert.equal((await getProps("/library", consumer)).rows.length, 0);
      assert.equal(
        (await fetch(base + download, { headers: { cookie: consumer } }))
          .status,
        404,
      );
    },
  );
  await t.test(
    "Creator profile, followers, wishlist and broadcast",
    async () => {
      await post("profile", { name: "Anna", bio: "Painter" }, owner);
      await post("follow", { id: sellerId }, buyer);
      assert.match(await get("/creator/" + sellerId, buyer), /Painter/);
      assert.equal((await getProps("/followers", owner)).rows.length, 1);
      await post("wishlist", { id }, buyer);
      assert.equal((await getProps("/wishlists", buyer)).rows[0].id, id);
      await post(
        "message",
        { kind: "emails", subject: "New guide", body: "Available" },
        owner,
      );
      assert.equal(
        (await getProps("/library", buyer)).messages[0].subject,
        "New guide",
      );
    },
  );
  await t.test("Membership renewals, cancellation and tax ledger", async () => {
    await post(
      "save",
      { ...product, kind: "membership", title: "Members", published: "on" },
      owner,
    );
    const membership = (await getProps("/products", owner)).rows.find(
      (p) => p.kind === "membership",
    );
    await post("buy", { id: membership.id }, buyer);
    const sub = (await getProps("/library", buyer)).rows.find(
      (x) => x.id === membership.id,
    ).subscription;
    await event("invoice.paid", {
      id: "in_test",
      billing_reason: "subscription_cycle",
      subscription: sub,
      subtotal: 1250,
      total: 1300,
    });
    assert.match(await get("/api/ledger", owner), /in_test/);
    await event("customer.subscription.deleted", { id: sub });
    assert.equal(
      (await getProps("/library", buyer)).rows.filter(
        (r) => r.id === membership.id,
      ).length,
      0,
    );
  });

  await t.test(
    "Guest checkout and claiming purchases from the same browser",
    async () => {
      const customer = account();
      const cart = await post("add", { id });
      const visitor = await post("pay", { email: customer.email }, cart);
      assert.match(await get("/library", visitor), /Private tutorial/);
      const claimed = await post("signup", customer, visitor);
      assert.match(await get("/library", claimed), /Private tutorial/);
      assert.equal(
        (
          await fetch(base + "/library", {
            headers: { cookie: visitor },
            redirect: "manual",
          })
        ).status,
        307,
      );
    },
  );
  await t.test("Account API and help article lookup", async () => {
    const api = async (path) => JSON.parse(await get("/api/v2/" + path, owner));
    assert.equal((await api("user")).user.id, sellerId);
    assert.equal((await api("products/" + id)).product.name, product.title);
    assert.equal((await api("help/articles")).count, 136);
    assert.match(
      (await api("help/articles/13-getting-paid")).help_article.content,
      /payout/i,
    );
    assert.ok((await api("sales/summary")).sales_count > 0);
  });

  await t.test("Product editor invitation, access and revocation", async () => {
    const editor = account();
    const session = await post("signup", editor);
    await post(
      "contact",
      { kind: "team", email: editor.email, role: "editor" },
      owner,
    );
    const invitation = (await getProps("/settings/team", owner)).rows[0];
    const path = "/settings/team?invite=" + invitation.id;
    assert.equal((await getProps(path, session)).invitation.role, "editor");
    await post("join", { id: invitation.id }, session);
    assert.equal((await getProps("/products", session)).shared.length, 3);
    await post(
      "save",
      { ...product, id, published: "on", title: "Edited" },
      session,
    );
    assert.equal(
      (await getProps("/products/" + id + "/edit", owner)).rows[0].title,
      "Edited",
    );
    await post(
      "contact",
      { id: invitation.id, kind: "team", remove: 1 },
      owner,
    );
    await post("save", { ...product, id }, session, 403);
    assert.equal((await getProps("/products", session)).shared.length, 0);
  });

  await t.test("Public MCP discovery and documentation", async () => {
    async function rpc(method, params = {}) {
      const r = await fetch(base + "/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      assert.equal(r.status, 200);
      return (await r.json()).result;
    }
    assert.equal((await rpc("tools/list")).tools.length, 3);
    const products = await rpc("tools/call", {
      name: "discover",
      arguments: { query: "Edited" },
    });
    assert.match(products.content[0].text, /Edited/);
    assert.doesNotMatch(products.content[0].text, /Private tutorial/);
    const help = await rpc("tools/call", {
      name: "read_help",
      arguments: { slug: "13-getting-paid" },
    });
    assert.match(help.content[0].text, /payout/i);
  });
});
