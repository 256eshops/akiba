import { query, member } from "../../lib/db";
import { can } from "../../lib/permissions";
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  const { id } = req.query;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
    return res.status(404).end();
  const [row] = await query(
    "SELECT m.content,a.path FROM category_media m LEFT JOIN active_categories a ON a.path=m.category WHERE m.id=$1",
    id,
  );
  if (!row || (!row.path && !can(await member(req), "catalog")))
    return res.status(404).end();
  res.setHeader(
    "Cache-Control",
    row.path ? "public, max-age=300" : "private, no-store",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "image/webp");
  res.send(Buffer.from(row.content, "base64"));
}
