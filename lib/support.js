import { randomUUID } from "node:crypto";
import { query, transaction } from "./db";
import { can } from "./permissions";
import { requireValue as check } from "./ak-config";

export async function requestsFor(user, queue) {
  if (queue) {
    check(can(user, "support"), "Reviewer access required.", 403);
    const rows = await query(
      `SELECT s.id,s.subject,s.message,s.topic,s.created,m.email,r.kind,r.listing,r.vendor,r.title,seller.email AS vendor_email,
      r.publisher,r.order_ref
      FROM ak_support_requests s JOIN members m ON m.id=s.owner
      LEFT JOIN ak_reports r ON r.ticket=s.id LEFT JOIN members seller ON seller.id=r.vendor
      WHERE s.answered IS NULL AND s.owner<>$1 AND (r.vendor IS NULL OR r.vendor<>$1) ORDER BY s.created LIMIT 50`,
      user.id,
    );
    if (!can(user, "vendors")) for (const row of rows) delete row.vendor_email;
    return rows;
  }
  return query(
    `SELECT id,topic,subject,message,created,reply,answered
    FROM ak_support_requests WHERE owner=$1 ORDER BY created DESC LIMIT 50`,
    user.id,
  );
}

function entry(value, limit) {
  check(
    typeof value === "string" &&
      value.trim() &&
      value.length <= limit &&
      !value.includes("\0"),
    "Enter a valid subject and message.",
  );
  return value.trim();
}

export async function supportAction(user, body) {
  check(user, "Sign in to request support.", 401);
  if (body.action === "reply") {
    check(can(user, "support"), "Reviewer access required.", 403);
    const [updated] = await query(
      `UPDATE ak_support_requests SET reply=$1, reviewer=$2, answered=$3
      WHERE id=$4 AND owner<>$2 AND answered IS NULL AND NOT EXISTS(SELECT 1 FROM ak_reports WHERE ticket=$4 AND vendor=$2) RETURNING id`,
      entry(body.reply, 3000),
      user.id,
      Date.now(),
      String(body.id),
    );
    check(updated, "This request is unavailable or already answered.", 409);
    return updated;
  }
  check(
    body.action === "create" &&
      [
        "Products",
        "Events",
        "Payments",
        "Premium",
        "Account",
        "Other",
      ].includes(body.topic),
    "Choose a support topic.",
  );
  const id = randomUUID();
  await transaction(async (run) => {
    await run(
      "INSERT INTO ak_support_requests(id,owner,topic,subject,message,created) VALUES($1,$2,$3,$4,$5,$6)",
      id,
      user.id,
      body.topic,
      entry(body.subject, 120),
      entry(body.message, 3000),
      Date.now(),
    );
    if (body.report) {
      const target =
        typeof body.report === "string" &&
        /^(event|product)-([a-f0-9-]{36})$/.exec(body.report);
      check(target, "Invalid report link.");
      const event = target[1] === "event";
      const [row] = await run(
        event
          ? "SELECT owner,title FROM ak_events WHERE id=$1 AND state='published'"
          : "SELECT owner,title FROM products WHERE id=$1 AND published=1",
        target[2],
      );
      check(row, "Listing unavailable.", 404);
      const [history] = await run(
        event
          ? "SELECT actor FROM ak_event_log WHERE event_id=$1 AND action IN ('publish','published') ORDER BY created DESC LIMIT 1"
          : "SELECT actor FROM ak_listing_history WHERE product=$1 AND action IN ('publish','file') ORDER BY created DESC LIMIT 1",
        target[2],
      );
      let order = null;
      if (body.order) {
        order = entry(body.order, 100);
        const [match] = await run(
          event
            ? "SELECT id FROM ak_bookings WHERE id=$1 AND event_id=$2 AND buyer=$3"
            : "SELECT id FROM receipts WHERE id=$1 AND product=$2 AND buyer=$3 UNION ALL SELECT id FROM ak_orders WHERE id=$1 AND product=$2 AND buyer=$3",
          order,
          target[2],
          user.id,
        );
        check(
          match,
          "This reference does not match your account and listing. Remove it to report without a linked order.",
        );
      }
      await run(
        "INSERT INTO ak_reports(ticket,kind,listing,vendor,title,publisher,order_ref) VALUES($1,$2,$3,$4,$5,$6,$7)",
        id,
        target[1],
        target[2],
        row.owner,
        row.title,
        history?.actor || null,
        order,
      );
    }
  });
  return { id };
}
