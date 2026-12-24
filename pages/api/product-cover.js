import { member, query } from "../../lib/db";
import { canEdit } from "../../lib/team";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.status(405).end();
  const id = String(req.query.id || "");
  if (!/^[a-f0-9-]{36}$/.test(id)) return res.status(404).end();
  // Only serve the re-encoded cover. Originals and buyer files stay private.
  const [row] = await query(
    `SELECT p.id,p.owner,p.published,c.content FROM details d
    JOIN products p ON p.id=d.product JOIN ak_assets a ON a.id=$1 AND a.kind='cover' AND a.ready=1
    JOIN ak_chunks c ON c.asset=a.id AND c.part=-1
    WHERE d.cover=$2 ORDER BY p.published DESC LIMIT 1`,
    id,
    "/api/product-cover?id=" + id,
  );
  if (!row) return res.status(404).end();
  if (!row.published) {
    const user = await member(req);
    if (!user || (user.id !== row.owner && !(await canEdit(user.id, row.id))))
      return res.status(404).end();
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "image/webp");
  return res.send(Buffer.from(row.content, "base64"));
}
