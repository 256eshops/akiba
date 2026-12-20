// Only preloaded by the isolated gateway test. Never contact an external service.
const entries = new Map();
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init),
    url = new URL(r.url);
  if (url.origin === "https://api.resend.com") {
    const message = await r.json();
    if (
      r.headers.get("authorization") !== "Bearer mail-fixture" ||
      url.pathname !== "/emails" ||
      !message.text.includes("/events/tickets/") ||
      !r.headers.get("idempotency-key") ||
      !message.to.endsWith("@example.org")
    )
      throw Error("Invalid email");
    return Response.json({ id: "mock" });
  }
  if (
    url.origin !== "https://api.sandbox.pawapay.io" ||
    r.headers.get("authorization") !== "Bearer fixture"
  )
    throw Error("Unexpected gateway request");
  if (r.method === "POST") {
    const body = await r.json();
    if (url.pathname === "/v2/refunds") {
      const deposit = entries.get("/v2/deposits/" + body.depositId);
      if (
        !deposit ||
        !body.refundId ||
        deposit.amount !== body.amount ||
        body.currency !== "UGX"
      )
        throw Error("Bad refund");
      const phone = deposit.payer.accountDetails.phoneNumber;
      const retry = entries.has("failed/" + body.depositId);
      entries.set("failed/" + body.depositId, true);
      entries.set(url.pathname + "/" + body.refundId, {
        ...body,
        country: "UGA",
        status: !retry && phone.endsWith("9") ? "FAILED" : "COMPLETED",
      });
      if (phone.endsWith("8"))
        throw Error("Connection lost after accepting the refund");
      return Response.json({ status: "ACCEPTED", refundId: body.refundId });
    }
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
