import { canEdit } from "../../lib/team";
import { member, query, guest } from "../../lib/db";
export default async function handler(req, res) {
  const user = (await member(req)) || (await guest(req));
  if (!user) return res.status(401).end();
  const [file] = await query(
    "SELECT f.* FROM files f JOIN products p ON f.product=p.id WHERE p.id=$1 AND (p.owner=$2 OR EXISTS(SELECT 1 FROM receipts r WHERE r.product=p.id AND r.buyer=$2 AND r.state='paid' AND r.archived<>2))",
    String(req.query.id),
    (await canEdit(user.id, String(req.query.id))) || user.id,
  );
  if (!file) return res.status(404).end();
  res.setHeader("Cache-Control", "private,no-store");
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    "attachment; filename*=UTF-8''" +
      encodeURIComponent(file.name).replaceAll("'", "%27"),
  );
  res.end(Buffer.from(file.content, "base64"));
}
