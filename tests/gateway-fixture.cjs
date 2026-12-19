// Only preloaded by the isolated gateway test. Never contact an external service.
const entries = new Map();
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init),
    url = new URL(r.url);
  if (
    url.origin !== "https://api.sandbox.pawapay.io" ||
    r.headers.get("authorization") !== "Bearer fixture"
  )
    throw Error("Unexpected gateway request");
  if (r.method === "POST") {
    const body = await r.json();
    const ref = body.depositId || body.payoutId;
    const number = (body.payer || body.recipient)?.accountDetails.phoneNumber;
    if (
      !ref ||
      !number ||
      body.currency !== "UGX" ||
      typeof body.amount !== "string"
    )
      throw Error("Bad request");
    if (number === "256751230004") body.amount = "1";
    entries.set(url.pathname + "/" + ref, {
      ...body,
      country: "UGA",
      status: "COMPLETED",
    });
    return Response.json({ status: "ACCEPTED" });
  }
  return Response.json(
    entries.has(url.pathname)
      ? { status: "FOUND", data: entries.get(url.pathname) }
      : { status: "NOT_FOUND" },
  );
};
