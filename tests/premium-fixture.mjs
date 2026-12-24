import Stripe from "stripe";
// The smoke process is isolated. Keep paid promotion checks off the network.
const testStripe = new Stripe("sk_test_fixture");
const promotions = new Map();
testStripe.checkout.sessions.constructor.prototype.create = async (
  payload,
  options,
) => {
  const { promotion } = payload.subscription_data.metadata;
  const price = payload.line_items[0].price_data;
  if (
    payload.mode !== "subscription" ||
    price.currency !== "ugx" ||
    price.unit_amount !== 15000000 ||
    price.recurring.interval !== "year" ||
    options.idempotencyKey !== "premium-" + promotion
  )
    throw Error("Unexpected subscription checkout");
  promotions.set("sub_" + promotion, payload.subscription_data.metadata);
  return {
    id: "cs_" + promotion,
    url: "https://checkout.stripe.test/" + promotion,
  };
};
testStripe.subscriptions.constructor.prototype.retrieve = async (id) => ({
  id,
  metadata: promotions.get(id),
  status: "active",
  cancel_at_period_end: false,
});
testStripe.subscriptions.constructor.prototype.update = async (id, params) => {
  if (!promotions.has(id) || !params.cancel_at_period_end)
    throw Error("Unexpected cancellation");
  return { id, cancel_at_period_end: true };
};
