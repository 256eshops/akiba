import { requireValue as check, paymentMode } from "../ak-config";
import { sellerAllowedSql } from "../seller-policy";
import { databaseUrl } from "../database-config.mjs";
import { can } from "../permissions";
import { money } from "../price";
import { ugx } from "../market";

export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export const lock = (alias) => (databaseUrl() ? " FOR UPDATE OF " + alias : "");
// Older editions predate category selection and belong at the Scholar root.
export function editionCategory() {
  const json = databaseUrl() ? "CAST(e.syllabus AS json)" : "e.syllabus";
  return `COALESCE(${json}->>'category','scholar')`;
}
// Match the marketplace's Scholar tree, including collections linked by admins.
function scholarPath(expr) {
  return `EXISTS (SELECT 1 FROM active_categories ac WHERE ac.path=${expr}
 AND (ac.path='scholar' OR ac.path LIKE 'scholar/%' OR EXISTS (
 SELECT 1 FROM active_categories root WHERE root.collection='scholar'
 AND (ac.path=root.path OR ac.path LIKE root.path || '/%'))))`;
}
export async function courseCategory(run, value = "scholar") {
  const path = text(value, 1600, true);
  check(
    (await run("SELECT 1 WHERE " + scholarPath("$1"), path)).length,
    "Choose an active Scholar category.",
  );
  return path;
}
export function available() {
  return `c.blocked=0 AND c.accepting=1 AND ${sellerAllowedSql("c.owner")}
AND EXISTS(SELECT 1 FROM active_categories WHERE path='scholar') AND ${scholarPath(editionCategory())}`;
}
export const safe = `c.blocked=0 AND NOT EXISTS(SELECT 1 FROM ak_vendor_applications v WHERE v.member=c.owner AND v.state='suspended')`;
export async function courseRow(run, id, writing = false) {
  check(typeof id === "string" && uuid.test(id), "Course not found.", 404);
  const [row] = await run(
    `SELECT c.*,CASE WHEN ${available()} THEN 1 ELSE 0 END AS listed,CASE WHEN ${safe} THEN 1 ELSE 0 END AS accessible,
  e.syllabus FROM ak_sc_courses c LEFT JOIN ak_sc_editions e ON e.course=c.id AND e.id=c.edition WHERE c.id=$1` +
      (writing ? lock("c") : ""),
    id,
  );
  check(row, "Course not found.", 404);
  return row;
}
export function requireOwner(user, row) {
  check(
    user?.id === row.owner && user.roles.includes("vendor"),
    "Instructor access required.",
    403,
  );
}
export const staffAccess = (user) => can(user, "vendors");
export async function products(run, owner, product = "") {
  const result = await run(
    `SELECT p.id,p.title,p.price,l.slug FROM products p LEFT JOIN ak_listings l ON l.product=p.id
    JOIN details d ON d.product=p.id WHERE p.owner=$1 AND p.published=1 AND p.price>0 AND d.kind<>'membership'
    AND NOT EXISTS(SELECT 1 FROM ak_runtime WHERE name='hold:products:'||p.id)
    AND ($2='' OR p.id=$2) ORDER BY p.created DESC`,
    owner,
    product,
  );
  return result.map((p) => ({
    id: p.id,
    title: p.title,
    price: p.slug ? ugx(p.price) : money(p.price),
  }));
}
export async function entitled(run, learner, product) {
  if (!product) return true;
  if (!learner) return false;
  const [purchase] = await run(
    `SELECT 1 FROM receipts WHERE buyer=$1 AND product=$2 AND state='paid' AND amount>0
    UNION ALL SELECT 1 FROM ak_orders o JOIN ak_licenses l ON l.order_id=o.id
    WHERE o.buyer=$1 AND o.product=$2 AND o.status='paid' AND o.mode=$3 AND l.revoked=0
    AND o.stage IN ('balance','full') AND NOT EXISTS(SELECT 1 FROM ak_disputes d WHERE d.order_id=coalesce(o.parent,o.id) AND d.status<>'dismissed') LIMIT 1`,
    learner,
    product,
    paymentMode(),
  );
  return !!purchase;
}
export async function enrollment(run, id, learner, writing = false) {
  const [row] = await run(
    `SELECT n.*,e.syllabus FROM ak_sc_enrollments n JOIN ak_sc_editions e ON n.edition=e.id
    JOIN ak_sc_courses c ON n.course=c.id WHERE n.course=$1 AND n.learner=$2 AND ${safe}` +
      (writing ? lock("n") : ""),
    id,
    learner,
  );
  check(row, "Enrollment required.", 403);
  const course = JSON.parse(row.syllabus);
  check(
    await entitled(run, learner, course.product),
    "An active course purchase is required.",
    403,
  );
  return { ...row, course, progress: JSON.parse(row.progress) };
}
export function text(value, max, required = false) {
  const v = typeof value === "string" ? value.trim() : "";
  check(
    v.length <= max &&
      (!required || v.length) &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v),
    "Check required fields and text length.",
  );
  return v;
}
