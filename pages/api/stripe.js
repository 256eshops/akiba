import { emailSale } from "../../lib/sale-alerts";
import { promotionEvent } from "../../lib/promotions";
import { complete } from "../../lib/payments";
import Stripe from "stripe";
import { initialize, query } from "../../lib/db";
export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.STRIPE_SECRET_KEY)
    return res.status(503).end();
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let event;
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    event = stripe.webhooks.constructEvent(
      Buffer.concat(chunks),
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return res.status(400).end();
  }
  await initialize();
  const data = event.data.object;
  if (await promotionEvent(event.type, data)) return res.status(200).end();
  if (
    [
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
    ].includes(event.type)
  ) {
    await complete(data);
  } else if (
    event.type === "charge.refunded" &&
    data.refunded &&
    data.payment_intent
  ) {
    await query(
      "UPDATE receipts SET state='refunded' WHERE payment=$1",
      data.payment_intent,
    );
  } else if (event.type === "customer.subscription.deleted") {
    await query(
      "UPDATE receipts SET state='canceled' WHERE subscription=$1",
      data.id,
    );
  } else if (
    event.type === "invoice.paid" &&
    data.billing_reason === "subscription_cycle"
  ) {
    const sub =
      data.parent?.subscription_details?.subscription || data.subscription;
    if (sub) {
      const inserted = await query(
        "INSERT INTO receipts SELECT $1,buyer,product,1,variant,$2,$3,$4,$5,state,$6,subscription,customer,0,referrer FROM receipts WHERE subscription=$7 ORDER BY created DESC LIMIT 1 ON CONFLICT DO NOTHING RETURNING id",
        data.id,
        data.subtotal,
        data.application_fee_amount || 0,
        data.total - data.subtotal,
        event.created * 1000,
        data.payment_intent || "",
        sub,
      );
      if (inserted.length && event.livemode === true)
        await emailSale("USD", data.id);
    }
  }
  res.status(200).end();
}
