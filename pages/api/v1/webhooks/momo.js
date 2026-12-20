import { createHmac, timingSafeEqual } from "node:crypto";
import { eventJobs } from "../../../../lib/event-jobs";
import { query } from "../../../../lib/db";
import { refreshOrder, payouts } from "../../../../lib/momo";
import { paymentMode } from "../../../../lib/ak-config";
export const config = { api: { bodyParser: false } };
// Optional signed relay. A valid signature only schedules a provider status check.
export default async function handler(req, res) {
  const secret = process.env.MOMO_CALLBACK_SECRET;
  if (
    req.method !== "POST" ||
    !secret ||
    !["live", "sandbox"].includes(paymentMode())
  )
    return res.status(403).end();
  let raw = Buffer.alloc(0);
  for await (const part of req) {
    if (raw.length + part.length > 32768) return res.status(413).end();
    raw = Buffer.concat([raw, part]);
  }
  const signature = Buffer.from(
    String(req.headers["x-callback-signature"] || ""),
    "hex",
  );
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(signature, expected)
  )
    return res.status(403).end();
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return res.status(400).end();
  }
  const [order] = await query(
    "SELECT * FROM ak_orders WHERE id=$1 AND mode=$2",
    String(body?.depositId || body?.externalId || ""),
    paymentMode(),
  );
  if (order)
    try {
      await refreshOrder(order);
    } catch (error) {
      return res.status(error.http || 502).end();
    }
  if (body?.refundId) {
    const [row] = await query(
      "SELECT id FROM ak_bookings WHERE refund_id=$1 AND state='refunding'",
      String(body.refundId),
    );
    if (row) await eventJobs(row.id);
  }
  if (body?.payoutId) await payouts();
  return res.status(204).end();
}
