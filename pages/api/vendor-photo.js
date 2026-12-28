import { member, query, profilesReady } from "../../lib/db";
import { can } from "../../lib/permissions";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "GET") return res.status(405).end();
  const user = await member(req);
  const { kind, application } = req.query;
  if (
    !user ||
    !["portrait", "document"].includes(kind) ||
    !(await profilesReady())
  )
    return res.status(404).end();
  const review = typeof application === "string" && can(user, "vendors");
  if (application !== undefined && !review) return res.status(404).end();
  const [row] = await query(
    `SELECT ${kind} AS photo FROM ak_vendor_profiles WHERE ${review ? "application" : "member"}=$1`,
    review ? application : user.id,
  );
  if (!row?.photo) return res.status(404).end();
  res.setHeader("Content-Type", "image/jpeg");
  res.end(Buffer.from(row.photo, "base64"));
}
