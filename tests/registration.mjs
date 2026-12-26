import assert from "node:assert/strict";
export const application = {
  action: "apply",
  name: "Example Vendor",
  country: "Uganda",
  city: "Kampala",
  phone: "+256771230001",
  kind: "individual",
  goods: "Books and events",
  beneficiary: "Example Vendor",
  wallet: "0771230001",
  accept: true,
};
export const decision = {
  action: "approve",
  reference: "CASE-ABC",
  note: "Checked",
  identity: true,
  payout: true,
};
export async function vendor(base, cookie, body, expected = 200) {
  const r = await fetch(base + "/api/v1/vendor", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await r.json();
  assert.equal(r.status, expected, JSON.stringify(result));
  return result;
}
export async function approveVendor(base, signIn, cookie) {
  const admin = await signIn("login", { email: "review@example.org" });
  const { id } = await vendor(base, cookie, application);
  await vendor(base, admin, { ...decision, id });
  return id;
}
