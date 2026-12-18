import Stripe from "stripe";
import { initialize, record } from "../../lib/db";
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
  if (
    [
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
    ].includes(event.type)
  ) {
    const session = event.data.object;
    const { buyer, product, app } = session.metadata || {};
    if (
      app === "akiba" &&
      buyer &&
      product &&
      session.payment_status === "paid"
    ) {
      await initialize();
      await record(buyer, product, session.amount_total);
    }
  }
  res.status(200).end();
}
