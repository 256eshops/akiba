import { cartId } from "./catalog";
import { digest, guest, query, transaction } from "./db";
import { randomUUID } from "node:crypto";
import { authCookie, authKit, authOrigin } from "./workos";

export async function logout(req, res) {
  res.setHeader("Set-Cookie", authCookie("session", "", 0));
  if (!req.cookies.session) return res.redirect(303, "/");
  const [current] = await query(
    "DELETE FROM auth_sessions WHERE token=$1 RETURNING session_id",
    digest(req.cookies.session),
  );
  const target =
    current &&
    authKit()?.getLogoutUrl({
      sessionId: current.session_id,
      returnTo: authOrigin() + "/",
    });
  return res.redirect(303, target || "/");
}

export async function revokeOthers(req, id) {
  const rows = await query(
    "DELETE FROM auth_sessions WHERE member=$1 AND token<>$2 RETURNING session_id",
    id,
    digest(req.cookies.session),
  );
  const kit = authKit();
  const revoked = await Promise.allSettled(
    rows.map((row) => kit.revokeSession({ sessionId: row.session_id })),
  );
  return revoked.every(
    (result) => result.status === "fulfilled" || result.reason?.status === 404,
  );
}

export async function startSession(req, res, auth, sealed) {
  const email = auth.user.email.toLowerCase();
  const name = [auth.user.firstName, auth.user.lastName]
    .filter(Boolean)
    .join(" ")
    .replace(/[\x00-\x1F]/g, " ")
    .trim()
    .slice(0, 100);
  // Preserve the local member ID, including for legacy accounts with a verified match.
  const member = await transaction(async (run) => {
    const [existing] = await run(
      "SELECT id FROM members WHERE workos_id=$1",
      auth.user.id,
    );
    const [linked] = existing
      ? await run(
          "UPDATE members SET email=$1 WHERE workos_id=$2 AND NOT EXISTS (SELECT 1 FROM members WHERE email=$1 AND id<>$3) RETURNING id",
          email,
          auth.user.id,
          existing.id,
        )
      : await run(
          "INSERT INTO members(id,email,workos_id) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET workos_id=excluded.workos_id WHERE members.workos_id IS NULL OR members.workos_id=excluded.workos_id RETURNING id",
          randomUUID(),
          email,
          auth.user.id,
        );
    // A WorkOS display name is optional and does not record terms acceptance.
    if (linked && name)
      await run(
        "INSERT INTO ak_customers(member,full_name,accepted) VALUES($1,$2,0) ON CONFLICT DO NOTHING",
        linked.id,
        name,
      );
    return linked;
  });
  if (!member) return false;
  const { id } = member;
  const visitor = await guest(req);
  if (visitor && visitor.email === email) {
    await query("UPDATE receipts SET buyer=$1 WHERE buyer=$2", id, visitor.id);
    await query(
      "INSERT INTO inbox SELECT message,$1,created FROM inbox WHERE recipient=$2 ON CONFLICT DO NOTHING",
      id,
      visitor.id,
    );
    await query("DELETE FROM guests WHERE id=$1", visitor.id);
  }
  if (req.cookies.cart) {
    const cart = cartId(req, null, null);
    await query(
      "INSERT INTO cart SELECT $1,product,variant,qty,code,referrer FROM cart WHERE cart_id=$2 ON CONFLICT DO NOTHING",
      id,
      cart,
    );
    await query("DELETE FROM cart WHERE cart_id=$1", cart);
  }

  const token = randomUUID();
  await query(
    "DELETE FROM auth_sessions WHERE token=$1 OR (member=$2 AND expires<=$3)",
    digest(req.cookies.session || ""),
    id,
    Date.now(),
  );
  await query(
    "INSERT INTO auth_sessions(token,member,expires,sealed,session_id) VALUES($1,$2,$3,$4,$5)",
    digest(token),
    id,
    Date.now() + 2592000000,
    sealed,
    auth.sessionId,
  );
  res.setHeader("Set-Cookie", [
    authCookie("auth_flow", "", 0),
    authCookie("registration", "", 0),
    authCookie("session", token, 2592000),
  ]);
  return true;
}
