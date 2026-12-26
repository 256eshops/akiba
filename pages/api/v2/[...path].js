import { articleText } from "../../../lib/articles";
import { member, query } from "../../../lib/db";
import docs from "../../../data/docs.json";
import { publicCategories } from "../../../lib/category-data";
import { origin } from "../../../lib/payments";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private,no-store");
  const user = await member(req);
  const fail = (status, message) =>
    res.status(status).json({ success: false, message });
  const ok = (body) => res.json({ success: true, ...body });
  if (!user) return fail(401, "Sign in first");
  if (req.method !== "GET") return fail(405, "Read only");
  const [resource, id, slug, extra] = req.query.path;
  const missing = () => fail(404, "Resource not found");
  if (extra) return missing();
  if (resource === "help" && id === "articles") {
    const q = String(req.query.query || "").toLowerCase();
    if (!slug) {
      const articles = docs.articles.filter((a) =>
        (a.title + " " + a.description).toLowerCase().includes(q),
      );
      return ok({ help_articles: articles, count: articles.length });
    }
    const article = docs.articles.find((a) => a.slug === slug);
    if (!article) return missing();
    const content = articleText(article);
    return ok({ help_article: { ...article, content } });
  }
  if (slug) return missing();
  if (resource === "categories" && !id)
    return ok({
      categories: (await publicCategories()).map(({ path, name }) => ({
        path,
        name,
      })),
    });
  if (resource === "user" && !id) {
    const [profile] = await query(
      "SELECT name,bio,website FROM profiles WHERE owner=$1",
      user.id,
    );
    return ok({
      user: {
        ...user,
        // Existing API clients use this field to check approval.
        vendor: user.vendorApproved,
        ...profile,
        profile_url: origin() + "/creator/" + user.id,
      },
    });
  }
  if (!user.vendorApproved && ["products", "sales"].includes(resource))
    return fail(403, "Vendor approval required.");
  if (resource === "products") {
    const rows = await query(
      "SELECT p.id,p.title AS name,p.price,p.description,p.published,d.kind,d.category,ak.slug FROM products p LEFT JOIN ak_listings ak ON ak.product=p.id LEFT JOIN details d ON d.product=p.id WHERE p.owner=$1 ORDER BY p.created DESC",
      user.id,
    );
    const products = rows.map((r) => ({
      ...r,
      published: !!r.published,
      currency: r.slug ? "ugx" : "usd",
      short_url: origin() + "/l/" + r.id,
    }));
    if (!id) return ok({ products });
    const product = products.find((p) => p.id === id);
    return product ? ok({ product }) : missing();
  }
  if (resource === "sales") {
    const sales = await query(
      "SELECT r.id,r.product AS product_id,p.title AS product_name,r.amount AS price,r.fee AS gumroad_fee,r.qty AS quantity,r.created,r.state,coalesce(m.email,g.email) AS email FROM receipts r JOIN products p ON r.product=p.id LEFT JOIN members m ON m.id=r.buyer LEFT JOIN guests g ON g.id=r.buyer WHERE p.owner=$1 ORDER BY r.created DESC",
      user.id,
    );
    if (!id) return ok({ sales });
    if (id === "summary") {
      const settled = sales.filter((r) => r.state !== "refunded");
      return ok({
        sales_count: settled.length,
        revenue: settled.reduce((n, r) => n + r.price, 0),
      });
    }
    const sale = sales.find((r) => r.id === id);
    return sale ? ok({ sale }) : missing();
  }
  return missing();
}
