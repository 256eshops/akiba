import { cartId } from "./catalog";
import { digest, guest, query } from "./db";
import { randomUUID } from "node:crypto";
export async function startSession(req, res, id, email) {
  const token = randomUUID();
  await query(
    "INSERT INTO sessions VALUES($1,$2,$3)",
    digest(token),
    id,
    Date.now() + 2592000000,
  );
  res.setHeader(
    "Set-Cookie",
    "session=" +
      token +
      "; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000" +
      (process.env.VERCEL ? "; Secure" : ""),
  );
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
}
