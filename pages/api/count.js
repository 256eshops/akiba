import { databaseConfigured } from "../../lib/database-config.mjs";
import { member } from "../../lib/db";
import { cartLines } from "../../lib/catalog";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if ((!req.cookies.cart && !req.cookies.session) || !databaseConfigured())
    return res.json({ cart_items_count: 0 });
  const items = await cartLines(req, await member(req));
  res.json({ cart_items_count: items.length });
}
