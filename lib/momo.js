import { randomUUID, randomInt, createHmac } from "node:crypto";
import { paymentMode, requireValue as check } from "./ak-config";
import { phoneNumber, networks, split, depositFor } from "./uganda";
import { query, transaction, digest } from "./db";

const day = 86400000;
const provider = (network) =>
  network === "mtn"
    ? process.env.PAWAPAY_MTN_PROVIDER || "MTN_MOMO_UGA"
    : process.env.PAWAPAY_AIRTEL_PROVIDER || "AIRTEL_OAPI_UGA";
async function gateway(path, body) {
  const base =
    paymentMode() === "live"
      ? "https://api.pawapay.io"
      : "https://api.sandbox.pawapay.io";
  const response = await fetch(base + "/v2/" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + process.env.PAWAPAY_TOKEN,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok)
    throw Object.assign(
      new Error(
        "Mobile Money provider unavailable. Check the order again shortly.",
      ),
      { http: 502, rejected: [400, 401, 403, 422].includes(response.status) },
    );
  return response.json();
}
function party(row) {
  return {
    type: "MMO",
    accountDetails: { phoneNumber: row.phone, provider: provider(row.network) },
  };
}
async function start(row, payout = false) {
  if (paymentMode() === "local") return "ACCEPTED";
  return (
    await gateway(payout ? "payouts" : "deposits", {
      [payout ? "payoutId" : "depositId"]: row.id,
      [payout ? "recipient" : "payer"]: party(row),
      amount: String(row.amount),
      currency: "UGX",
      customerMessage: payout ? "AKIBA earnings" : "AKIBA order",
    })
  ).status;
}
// Neither browser responses nor callback bodies authorize delivery. Re-read the provider record.
async function status(row, payout = false) {
  if (paymentMode() === "local") return payout ? "COMPLETED" : "PENDING";
  const result = await gateway((payout ? "payouts/" : "deposits/") + row.id);
  if (result.status !== "FOUND")
    return result.status === "NOT_FOUND" ? "MISSING" : "PENDING";
  const d = result.data;
  const account = (payout ? d.recipient : d.payer)?.accountDetails;
  check(
    (payout ? d.payoutId : d.depositId) === row.id &&
      d.currency === "UGX" &&
      d.country === "UGA" &&
      Number(d.amount) === row.amount &&
      account?.phoneNumber === row.phone &&
      account.provider === provider(row.network),
    "The provider record needs review.",
    409,
  );
  return d.status;
}

const proof = (member, phone, code) =>
  createHmac("sha256", process.env.WORKOS_COOKIE_PASSWORD)
    .update([member, phone, code].join("|"))
    .digest("hex");
export async function walletAction(member, body) {
  const phone = phoneNumber(body.phone);
  const network = body.network;
  check(
    phone && Object.hasOwn(networks, network),
    "Enter a Ugandan mobile number and network.",
  );
  check(
    !(
      await query(
        "SELECT 1 FROM ak_wallets WHERE member=$1 OR phone=$2",
        member,
        phone,
      )
    ).length,
    "This account or wallet is already linked.",
    409,
  );
  if (body.action === "request") {
    check(
      paymentMode() !== "disabled",
      "Mobile Money is not configured yet.",
      503,
    );
    const now = Date.now(),
      code = String(randomInt(100000, 1000000));
    await transaction(async (run) => {
      await run(
        "DELETE FROM ak_challenges WHERE (member=$1 OR phone=$2) AND created<$3",
        member,
        phone,
        now - 60000,
      );
      const inserted = await run(
        "INSERT INTO ak_challenges VALUES($1,$2,$3,$4,0,$5) ON CONFLICT DO NOTHING RETURNING member",
        member,
        phone,
        network,
        proof(member, phone, code),
        now,
      );
      check(
        inserted.length,
        "Wait a minute before requesting another code.",
        429,
      );
    });
    if (paymentMode() === "local") return { testCode: code };
    check(
      process.env.AT_USERNAME && process.env.AT_API_KEY,
      "Wallet SMS verification is unavailable.",
      503,
    );
    const predicted = await gateway("predict-provider", { phoneNumber: phone });
    check(
      predicted.country === "UGA" && predicted.provider === provider(network),
      "Check the network for this number.",
    );
    const sent = await fetch(
      "https://api.africastalking.com/version1/messaging",
      {
        method: "POST",
        signal: AbortSignal.timeout(9000),
        headers: { apiKey: process.env.AT_API_KEY, Accept: "application/json" },
        body: new URLSearchParams({
          username: process.env.AT_USERNAME,
          to: "+" + phone,
          message:
            "AKIBA wallet code " +
            code +
            ". Valid for 5 minutes. Do not share it.",
        }),
      },
    );
    check(
      sent.ok &&
        (await sent.json()).SMSMessageData?.Recipients?.[0]?.status ===
          "Success",
      "Unable to send an SMS. Try again later.",
      502,
    );
    return { sent: true };
  }
  check(body.action === "verify", "Unknown wallet action.");
  const handle = String(body.handle || "")
    .toLowerCase()
    .trim();
  const name = String(body.name || "")
    .trim()
    .slice(0, 90);
  check(
    /^[a-z][a-z0-9_]{2,23}$/.test(handle) && handle !== "discover" && name,
    "Enter your name and a 3–24 character handle using letters, digits and underscores.",
  );
  const [attempt] = await query(
    "UPDATE ak_challenges SET attempts=attempts+1 WHERE member=$1 AND phone=$2 AND network=$3 AND created>$4 AND attempts<5 RETURNING proof",
    member,
    phone,
    network,
    Date.now() - 300000,
  );
  check(
    attempt && attempt.proof === proof(member, phone, body.code),
    "The code is invalid or expired.",
    403,
  );
  await transaction(async (run) => {
    check(
      (
        await run(
          "DELETE FROM ak_challenges WHERE member=$1 AND proof=$2 RETURNING member",
          member,
          attempt.proof,
        )
      ).length,
      "Code already used.",
      409,
    );
    const inserted = await run(
      "INSERT INTO ak_wallets(member,handle,phone,network,display_name,registration,created) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING member",
      member,
      handle,
      phone,
      network,
      name,
      String(body.registration || "")
        .trim()
        .slice(0, 80),
      Date.now(),
    );
    check(inserted.length, "Handle or wallet already in use.", 409);
  });
  return { linked: true };
}

export async function createOrder({ user, browser, body }) {
  const mode = paymentMode();
  check(
    mode !== "disabled",
    "Mobile Money is unavailable. No charge has been made.",
    503,
  );
  const phone = phoneNumber(body.phone),
    network = body.network;
  const name = String(body.name || "")
    .trim()
    .slice(0, 80);
  check(
    phone && Object.hasOwn(networks, network) && (name || body.parent),
    "Enter your name, phone number and network.",
  );
  check(
    typeof body.requestKey === "string" &&
      /^[\da-f-]{36}$/.test(body.requestKey),
    "Missing checkout reference.",
  );
  const key = digest(browser + ":" + body.requestKey);
  const [existing] = await query(
    "SELECT id FROM ak_orders WHERE request_key=$1",
    key,
  );
  if (existing) return existing;
  let order;
  if (body.parent) {
    const [deposit] = await query(
      "SELECT o.* FROM ak_orders o JOIN ak_licenses l ON l.order_id=o.id WHERE o.id=$1 AND ((o.browser=$2 AND o.buyer IS NULL) OR o.buyer=$3) AND NOT EXISTS(SELECT 1 FROM ak_disputes WHERE order_id=o.id AND status<>'dismissed') AND o.owner IN (SELECT member FROM ak_wallets WHERE suspended=0) AND o.stage='deposit' AND l.revoked=0 AND o.status='paid' AND o.mode=$4",
      String(body.parent),
      browser,
      user?.id || null,
      mode,
    );
    check(
      deposit && deposit.phone === phone && deposit.network === network,
      "Use the original wallet and device for this balance.",
      403,
    );
    const [prior] = await query(
      "SELECT id FROM ak_orders WHERE parent=$1 AND status<>'failed'",
      deposit.id,
    );
    if (prior) return prior;
    order = {
      ...deposit,
      parent: deposit.id,
      stage: "balance",
      amount: deposit.total - deposit.amount,
    };
  } else {
    const [tier] = await query(
      "SELECT t.*,p.owner,a.installments,w.phone FROM ak_tiers t JOIN products p ON p.id=t.product JOIN ak_listings a ON a.product=p.id JOIN ak_wallets w ON w.member=p.owner WHERE t.product=$1 AND t.tier=$2 AND p.published=1 AND w.suspended=0",
      String(body.product),
      String(body.tier),
    );
    check(
      tier && tier.owner !== user?.id && phone !== tier.phone,
      "This purchase is unavailable.",
    );
    const [ref] = await query(
      "SELECT member,phone FROM ak_wallets WHERE handle=$1 AND suspended=0",
      String(body.ref || "").toLowerCase(),
    );
    const affiliate =
      ref &&
      ref.member !== tier.owner &&
      ref.member !== user?.id &&
      ref.phone !== phone
        ? ref.member
        : null;
    const deposit = !!body.deposit;
    check(
      !deposit || (tier.installments && tier.tier === "Premium"),
      "Installments are only offered on eligible Premium plans.",
    );
    order = {
      ...tier,
      total: tier.amount,
      amount: deposit ? depositFor(tier.amount) : tier.amount,
      stage: deposit ? "deposit" : "full",
      parent: null,
      affiliate,
    };
  }
  const id = randomUUID(),
    now = Date.now();
  check(
    body.amount === order.amount,
    "The price changed. Reload and confirm the current price.",
    409,
  );
  const inserted = await transaction(async (run) => {
    const [recent] = await run(
      "SELECT count(*) AS n FROM ak_orders WHERE (browser=$1 OR phone=$2) AND created>$3",
      browser,
      phone,
      now - 60000,
    );
    check(
      Number(recent.n) < 5,
      "Wait a minute before starting another payment.",
      429,
    );
    return run(
      "INSERT INTO ak_orders(id,owner,product,buyer,browser,buyer_name,phone,network,affiliate,tier,asset,stage,parent,total,amount,mode,status,created,request_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'pending',$17,$18) ON CONFLICT DO NOTHING RETURNING id",
      id,
      order.owner,
      order.product,
      order.buyer || user?.id || null,
      browser,
      order.buyer_name || name,
      phone,
      network,
      order.affiliate,
      order.tier,
      order.asset,
      order.stage,
      order.parent,
      order.total,
      order.amount,
      mode,
      now,
      key,
    );
  });
  if (!inserted.length) {
    const [prior] = await query(
      "SELECT id FROM ak_orders WHERE request_key=$1 OR (parent=$2 AND status<>'failed' AND ((browser=$3 AND buyer IS NULL) OR buyer=$4))",
      key,
      order.parent,
      browser,
      user?.id || null,
    );
    check(prior, "Payment already in progress.", 409);
    return prior;
  }
  // A timeout is ambiguous. Retain the same reference for provider lookup.
  const response = await start({
    id,
    phone,
    network,
    amount: order.amount,
  }).catch((error) => (error.rejected ? "REJECTED" : "UNKNOWN"));
  if (response === "REJECTED")
    await query(
      "UPDATE ak_orders SET status='failed' WHERE id=$1 AND status='pending'",
      id,
    );
  return { id };
}

async function post(run, event, order, legs) {
  check(
    legs.reduce((sum, [, amount]) => sum + amount, 0) === 0,
    "Unbalanced transaction.",
    500,
  );
  for (const [account, delta, member = null] of legs) {
    await run(
      "INSERT INTO ak_postings VALUES($1,$2,$3,$4,$5,$6)",
      event,
      account,
      member,
      order,
      delta,
      Date.now(),
    );
  }
}
async function settle(order) {
  return transaction(async (run) => {
    const now = Date.now();
    // Lock the seller row so concurrent checkouts count the same first three orders.
    const [wallet] = await run(
      "UPDATE ak_wallets SET verified=verified WHERE member=$1 RETURNING *",
      order.owner,
    );
    const [count] = await run(
      "SELECT count(*) AS n FROM ak_orders o JOIN ak_licenses l ON l.order_id=o.id WHERE o.owner=$1 AND o.status='paid' AND o.mode=$2 AND o.stage<>'deposit' AND l.revoked=0 AND NOT EXISTS(SELECT 1 FROM ak_disputes WHERE order_id=coalesce(o.parent,o.id) AND status<>'dismissed')",
      order.owner,
      order.mode,
    );
    const changed = await run(
      "UPDATE ak_orders SET status='paid',paid=$1 WHERE id=$2 AND status='pending' RETURNING id",
      now,
      order.id,
    );
    if (!changed.length) return;
    const held = !wallet.verified && Number(count.n) < 3;
    const { creator, platform, affiliate } = split(
      order.amount,
      !!order.affiliate,
    );
    const legs = [
      ["collections", -order.amount],
      ["platform", platform],
      [held ? "escrow" : "creator", creator, order.owner],
    ];
    const queue = async (w, role, amount, hold) =>
      run(
        "INSERT INTO ak_transfers VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        randomUUID(),
        order.id,
        w.member,
        role,
        amount,
        w.phone,
        w.network,
        hold ? "held" : "queued",
        hold ? now + day : now,
        now,
      );
    await queue(wallet, "creator", creator, held);
    if (affiliate) {
      const [promoter] = await run(
        "SELECT * FROM ak_wallets WHERE member=$1",
        order.affiliate,
      );
      legs.push(["affiliate", affiliate, promoter.member]);
      await queue(promoter, "affiliate", affiliate, false);
    }
    await post(run, "sale:" + order.id, order.id, legs);
    await run(
      "INSERT INTO ak_licenses(id,order_id,issued) VALUES($1,$2,$3)",
      randomUUID(),
      order.id,
      now,
    );
  });
}

async function transfer(row) {
  const now = Date.now();
  if (row.status === "held") {
    await transaction(async (run) => {
      const changed = await run(
        "UPDATE ak_transfers SET status='queued',updated=$1 WHERE id=$2 AND status='held' AND due<=$1 RETURNING id",
        now,
        row.id,
      );
      if (changed.length)
        await post(run, "release:" + row.id, row.order_id, [
          ["escrow", -row.amount, row.member],
          ["creator", row.amount, row.member],
        ]);
    });
  }
  const claimed = await query(
    "UPDATE ak_transfers SET status='processing',updated=$1 WHERE id=$2 AND member IN (SELECT member FROM ak_wallets WHERE suspended=0) AND order_id IN (SELECT o.id FROM ak_orders o JOIN ak_licenses l ON l.order_id=o.id WHERE l.revoked=0 AND NOT EXISTS(SELECT 1 FROM ak_disputes WHERE order_id=coalesce(o.parent,o.id) AND status<>'dismissed')) AND (status='queued' OR (status='processing' AND updated<$3)) RETURNING id",
    now,
    row.id,
    now - 30000,
  );
  if (!claimed.length) return;
  // Every retry uses the original provider UUID, including after a lost response.
  let outcome =
    row.status === "processing" ? await status(row, true) : "MISSING";
  if (outcome === "MISSING") {
    const result = await start(row, true);
    outcome = result === "REJECTED" ? "FAILED" : await status(row, true);
  }
  if (!["FAILED", "COMPLETED"].includes(outcome)) return;
  await transaction(async (run) => {
    const updated = await run(
      "UPDATE ak_transfers SET status=$1,updated=$2 WHERE id=$3 AND status='processing' RETURNING id",
      outcome === "COMPLETED" ? "paid" : "failed",
      Date.now(),
      row.id,
    );
    if (updated.length && outcome === "COMPLETED")
      await post(run, "payout:" + row.id, row.order_id, [
        [row.role, -row.amount, row.member],
        ["collections", row.amount],
      ]);
  });
}
export async function payouts(orderId = null) {
  const mode = paymentMode();
  if (
    mode === "disabled" ||
    (mode === "live" && process.env.AKIBA_LIVE_PAYOUTS !== "1")
  )
    return;
  const rows = await query(
    "SELECT t.* FROM ak_transfers t JOIN ak_orders o ON o.id=t.order_id JOIN ak_wallets w ON w.member=t.member JOIN ak_licenses l ON l.order_id=o.id WHERE o.mode=$1 AND t.due<=$2 AND t.status IN ('queued','held','processing') AND w.suspended=0 AND l.revoked=0 AND NOT EXISTS(SELECT 1 FROM ak_disputes WHERE order_id=coalesce(o.parent,o.id) AND status<>'dismissed') AND ($3='' OR t.order_id=$3) ORDER BY t.updated LIMIT 12",
    mode,
    Date.now(),
    orderId || "",
  );
  const results = await Promise.allSettled(rows.map(transfer));
  return results.filter((x) => x.status === "rejected").length;
}
export async function refreshOrder(row, simulation) {
  if (
    row.status !== "pending" ||
    row.mode !== paymentMode() ||
    row.mode === "disabled"
  )
    return;
  const outcome = row.mode === "local" ? simulation : await status(row);
  if (outcome === "COMPLETED") {
    await settle(row);
    await payouts(row.id);
  } else if (outcome === "FAILED")
    await query(
      "UPDATE ak_orders SET status='failed' WHERE id=$1 AND status='pending'",
      row.id,
    );
}
export async function reconcile() {
  const pending = await query(
    "SELECT * FROM ak_orders WHERE status='pending' AND mode=$1 ORDER BY checked,created LIMIT 15",
    paymentMode(),
  );
  const checks = await Promise.allSettled(
    pending.map(async (row) => {
      await query(
        "UPDATE ak_orders SET checked=$1 WHERE id=$2",
        Date.now(),
        row.id,
      );
      await refreshOrder(row);
    }),
  );
  const payoutErrors = (await payouts()) || 0;
  const imbalances = await query(
    "SELECT event FROM ak_postings GROUP BY event HAVING SUM(delta)<>0",
  );
  const totals = await query(
    "SELECT o.mode,p.account,SUM(p.delta) AS amount FROM ak_postings p JOIN ak_orders o ON p.order_id=o.id GROUP BY o.mode,p.account",
  );
  // Compare provider references in the imported cumulative UGX settlement feed.
  const differences = await query(`WITH local_entries AS (
    SELECT id AS reference,'deposit' AS kind,amount FROM ak_orders WHERE status='paid'
    UNION ALL SELECT id,'payout',amount FROM ak_transfers WHERE status='paid'
  ) SELECT x.reference,x.kind,x.amount AS internal,s.amount AS external FROM local_entries x
    LEFT JOIN ak_statements s ON x.reference=s.reference
    WHERE s.reference IS NULL OR x.amount<>s.amount OR s.kind<>x.kind
    UNION ALL SELECT s.reference,s.kind,NULL,s.amount FROM ak_statements s
    LEFT JOIN local_entries x ON x.reference=s.reference WHERE x.reference IS NULL LIMIT 100`);
  return {
    imbalances,
    totals,
    differences,
    unavailable:
      payoutErrors + checks.filter((r) => r.status === "rejected").length,
  };
}
