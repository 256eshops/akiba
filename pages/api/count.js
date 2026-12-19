import { member } from "../../lib/db";
import { cartLines } from "../../lib/catalog";
export default async function handler(req, res) {
  if (!req.cookies.cart && !req.cookies.session)
    return res.json({ cart_items_count: 0 });
  const items = await cartLines(req, await member(req));
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ cart_items_count: items.length });
}
