import { query } from "./db";
import { configured } from "./mail";
import { appOrigin } from "./app-origin.mjs";
import { ugx } from "./market";
import { money } from "./price";

// The payment ledger is the inbox. Duplicate callbacks cannot create extra alerts.
export async function saleAlerts(member) {
  return query(
    `SELECT * FROM (
    SELECT t.id, t.role, t.amount, t.status, o.paid AS created, o.stage, p.title, 'UGX' AS currency, o.mode
    FROM ak_transfers t JOIN ak_orders o ON o.id=t.order_id JOIN products p ON p.id=o.product
    JOIN ak_licenses l ON l.order_id=o.id AND l.revoked=0
    WHERE t.member=$1 AND t.role IN ('creator','affiliate') AND t.status<>'cancelled'
    AND o.status='paid' AND o.stage IN ('full','deposit','balance')
    AND NOT EXISTS (SELECT 1 FROM ak_disputes d WHERE d.order_id=coalesce(o.parent,o.id) AND d.status<>'dismissed')
    UNION ALL
    SELECT r.id,'creator',r.amount-r.fee,'confirmed',r.created,'full',p.title,'USD','card'
    FROM receipts r JOIN products p ON p.id=r.product
    WHERE p.owner=$1 AND r.state='paid' AND r.amount>0
  ) alerts ORDER BY created DESC,id DESC LIMIT 12`,
    member,
  );
}

// Only live settlement calls this. Mail delivery can never roll back a sale.
export async function emailSale(currency, id) {
  if (!configured()) return;
  try {
    const rows =
      currency === "UGX"
        ? await query(
            `SELECT t.id,t.amount,t.role,m.email,p.title,o.stage FROM ak_transfers t
      JOIN ak_orders o ON o.id=t.order_id JOIN products p ON p.id=o.product JOIN members m ON t.member=m.id
      WHERE t.order_id=$1 AND o.status='paid' AND o.mode='live' AND t.role IN ('creator','affiliate')`,
            id,
          )
        : await query(
            `SELECT r.id,r.amount-r.fee AS amount,'creator' AS role,m.email,p.title,'full' AS stage
        FROM receipts r JOIN products p ON p.id=r.product JOIN members m ON p.owner=m.id
        WHERE r.id=$1 AND r.state='paid' AND r.amount>0`,
            id,
          );
    await Promise.all(
      rows.map(async (row) => {
        const affiliate = row.role === "affiliate";
        const label = affiliate
          ? "New referral commission"
          : row.stage === "deposit"
            ? "Deposit received"
            : row.stage === "balance"
              ? "Balance received"
              : "New product sale";
        const amount = currency === "UGX" ? ugx(row.amount) : money(row.amount);
        const path =
          currency === "USD"
            ? "/dashboard/sales"
            : affiliate
              ? "/earn?view=affiliate"
              : "/earn?view=vendor";
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: AbortSignal.timeout(3000),
          headers: {
            Authorization: "Bearer " + process.env.RESEND_API_KEY,
            "Content-Type": "application/json",
            "Idempotency-Key": "sale-" + row.id,
          },
          body: JSON.stringify({
            from: process.env.MAIL_FROM,
            to: row.email,
            subject: "AKIBA · " + label + " · " + amount,
            text: [
              label,
              row.title.replace(/[\r\n]/g, " "),
              "Your earnings · " + amount,
              "Payment confirmed. Check your dashboard for payout status.",
              appOrigin() + path,
            ].join("\n"),
          }),
        });
        if (!r.ok) throw Error("Delivery failed");
      }),
    );
  } catch {
    console.warn("Sale email unavailable. In-app alerts remain available.");
  }
}
