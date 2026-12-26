import { databaseUrl } from "./database-config.mjs";
import { randomUUID } from "node:crypto";
import { query, transaction } from "./db";
import { can } from "./permissions";
import { requireValue as check } from "./ak-config";
import { phoneNumber } from "./uganda";

export const approvalMessage =
  "Finish seller verification in your dashboard to use this feature.";

// Serialize publication with a moderator's suspension, including team edits.
export async function lockVendor(run, member) {
  const [row] = await run(
    "UPDATE ak_vendor_applications SET state=state WHERE member=$1 AND state<>'rejected' RETURNING state",
    member,
  );
  if (row?.state === "suspended") return false;
  if (row?.state === "approved") return true;
  // Recheck in the write transaction, including for a team member's listing.
  const [optional] = await run(
    "SELECT setting FROM ak_runtime WHERE name='seller-verification' AND setting='optional'" +
      (databaseUrl() ? " FOR SHARE" : ""),
  );
  return !!optional;
}

// A private draft can be prepared before verification. Serialize draft changes
// with approval and suspension so stale sessions cannot keep writing.
export async function lockDraftOwner(run, member) {
  const [row] = await run(
    "UPDATE ak_vendor_applications SET state=state WHERE member=$1 AND state<>'rejected' RETURNING state",
    member,
  );
  return row?.state !== "suspended";
}

export async function onHold(run, section, id) {
  return (
    (
      await run(
        "SELECT 1 FROM ak_runtime WHERE name=$1",
        "hold:" + section + ":" + id,
      )
    ).length > 0
  );
}

export async function productHistory(run, id, actor, action) {
  await run(
    "INSERT INTO ak_listing_history VALUES($1,$2,$3,$4,$5)",
    randomUUID(),
    id,
    actor,
    action,
    Date.now(),
  );
}

function field(value, label, max = 120) {
  const s = typeof value === "string" ? value.trim() : "";
  check(
    s.length >= 2 && s.length <= max && !/[\x00-\x1f]/.test(s),
    "Check " + label + ".",
  );
  return s;
}

export async function vendorAction(user, body) {
  check(user, "Sign in first.", 401);
  const now = Date.now(),
    { action } = body;
  if (action === "apply") {
    const id = randomUUID(),
      org = body.kind === "business";
    check(org || body.kind === "individual", "Choose an applicant type.");
    check(body.accept === true, "Accept the vendor rules.");
    const phone = field(body.phone, "contact number", 30).replace(
      /[ ()-]/g,
      "",
    );
    check(
      /^\+[1-9]\d{7,14}$/.test(phone),
      "Include the country calling code, for example +256.",
    );
    const wallet = body.wallet ? phoneNumber(body.wallet) : "";
    check(wallet !== null, "Check the Ugandan payout number.");
    const [linked] = await query(
      "SELECT phone FROM ak_wallets WHERE member=$1",
      user.id,
    );
    check(
      !linked || wallet === linked.phone,
      "Use the Mobile Money number linked to your account.",
    );
    const [row] = await query(
      `INSERT INTO ak_vendor_applications
   (id,member,email,legal_name,business,registration,country,city,phone,goods,beneficiary,wallet_phone,submitted,state)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending') ON CONFLICT DO NOTHING RETURNING id`,
      id,
      user.id,
      user.email,
      field(body.name, "legal name"),
      org ? field(body.business, "registered business") : "",
      org ? field(body.registration, "business registration") : "",
      field(body.country, "country", 80),
      field(body.city, "city or district", 80),
      phone,
      field(body.goods, "products or events", 300),
      field(body.beneficiary, "payout account name"),
      wallet,
      now,
    );
    check(row, "You already have an application. Check My account.", 409);
    return row;
  }
  check(can(user, "vendors"), "Reviewer access required.", 403);
  const note = field(body.note, "review note", 500);
  return transaction(async (run) => {
    const approve = action === "approve",
      suspend = action === "suspend";
    check(
      approve || suspend || action === "reject",
      "Unknown review decision.",
    );
    const state = approve ? "approved" : suspend ? "suspended" : "rejected";
    const evidence = approve
      ? field(body.reference, "private verification reference", 100)
      : null;
    if (approve)
      check(
        body.identity === true && body.payout === true && evidence.length >= 4,
        "Verify the identity and payout beneficiary and record a case reference.",
      );
    const [row] = await run(
      `UPDATE ak_vendor_applications SET state=$1,reviewer=$2,reviewed=$3,note=$4,evidence=coalesce($5,evidence)
   WHERE id=$6 AND member<>$2 AND state=$7 RETURNING member,id`,
      state,
      user.id,
      now,
      note,
      evidence,
      String(body.id),
      suspend ? "approved" : "pending",
    );
    check(
      row,
      "Decision is stale or you are reviewing your own application.",
      409,
    );
    await run(
      "INSERT INTO ak_reviews VALUES($1,$2,$3,$4,$5,$6)",
      randomUUID(),
      user.id,
      "vendor-" + state,
      row.id,
      note,
      now,
    );
    if (suspend) {
      await run(
        "UPDATE products SET published=0 WHERE owner=$1 AND published=1",
        row.member,
      );
      await run(
        "UPDATE ak_events SET state='paused',changed=$2 WHERE owner=$1 AND state='published'",
        row.member,
        now,
      );
    }
    return { state };
  });
}

export async function vendorReview(user, member, page) {
  check(can(user, "vendors"), "Reviewer access required.", 403);
  if (!member)
    return {
      queue: await query(
        `SELECT v.id,v.member,v.legal_name,v.submitted,v.state,m.email
 FROM ak_vendor_applications v JOIN members m ON m.id=v.member
 ORDER BY CASE WHEN v.state='pending' THEN 0 ELSE 1 END,v.submitted DESC,v.id LIMIT 31 OFFSET $1`,
        page * 30,
      ),
    };
  const [seller] = await query(
    "SELECT id,email FROM members WHERE id=$1",
    member,
  );
  if (!seller) return null;
  const applications = await query(
    "SELECT * FROM ak_vendor_applications WHERE member=$1 ORDER BY submitted DESC",
    member,
  );
  const decisions = await query(
    `SELECT r.action,r.reason,r.created,m.email FROM ak_reviews r JOIN ak_vendor_applications v ON v.id=r.subject JOIN members m ON m.id=r.reviewer WHERE v.member=$1 ORDER BY r.created DESC`,
    member,
  );
  const reports = await query(
    `SELECT r.*,s.created,s.message,s.answered FROM ak_reports r JOIN ak_support_requests s ON s.id=r.ticket WHERE r.vendor=$1 ORDER BY s.created DESC LIMIT 50`,
    member,
  );
  return { seller, applications, decisions, reports };
}
