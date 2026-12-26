import { member, query } from "../../lib/db";
export default async function handler(req, res) {
  const user = await member(req);
  if (!user) return res.status(401).end();
  if (!user.vendorApproved) return res.status(403).end();
  const rows = await query(
    "SELECT r.id,r.created,r.product,r.qty,r.amount,r.tax,r.fee,r.state FROM receipts r JOIN products p ON p.id=r.product WHERE p.owner=$1 ORDER BY r.created DESC",
    user.id,
  );
  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="transactions.csv"',
  );
  res.send(
    [
      "receipt,unix_ms,product,quantity,subtotal_cents,tax_cents,fee_cents,state",
      ...rows.map((r) => Object.values(r).join(",")),
    ].join("\r\n"),
  );
}
