import { member } from "../../lib/db";
import { saleAlerts } from "../../lib/sale-alerts";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.status(405).end();
  const user = await member(req);
  if (!user) return res.status(401).end();
  return res.json({ member: user.id, alerts: await saleAlerts(user.id) });
}
