import { marketplaceKinds } from "./categories";
import { examples } from "./market";
import { languages } from "./uganda";
import { catalog, columns } from "./catalog";

export function discoveryOptions(q) {
  const choice = (name, options) => (options.includes(q[name]) ? q[name] : "");
  const bound = (price) =>
    typeof price === "string" && /^\d{1,10}(\.\d{1,2})?$/.test(price)
      ? price
      : "";
  const price = choice("price", ["free", "paid"]);
  const min = price === "free" ? "" : bound(q.min);
  const max = price === "free" ? "" : bound(q.max);
  const currency =
    choice("currency", ["USD", "UGX"]) || (min || max ? "UGX" : "");
  return {
    sort: choice("sort", ["price", "highest", "recent"]) || "recent",
    filters: {
      currency,
      price,
      min,
      max,
      kind: choice("kind", Object.keys(marketplaceKinds)),
      language: choice("language", languages),
      verified: choice("verified", ["1"]),
    },
  };
}

export function termsFor(category, rows) {
  return [
    category,
    ...rows.filter((c) => c.collection === category).map((c) => c.path),
  ];
}

// Downloadable products and paid courses use the same listing prices.
export function priceConditions(f, param) {
  const where = [];
  if (f.currency)
    where.push(
      f.currency === "USD" ? "ak.slug IS NULL" : "ak.slug IS NOT NULL",
    );
  if (f.price) where.push(f.price === "free" ? "p.price=0" : "p.price>0");
  // USD is stored in cents. Ranges always refer to one currency.
  const units = (value) =>
    f.currency === "USD" ? Math.round(Number(value) * 100) : Number(value);
  if (f.min)
    where.push(
      "p.price>=CAST(" + param(Math.ceil(units(f.min))) + " AS BIGINT)",
    );
  if (f.max)
    where.push(
      "p.price<=CAST(" + param(Math.floor(units(f.max))) + " AS BIGINT)",
    );
  return where;
}

export function discoveryQuery(
  { category, categoryRows, search, filters: f, sort, view, user, now, mode },
  sponsored = false,
) {
  const values = [];
  const param = (value) => {
    values.push(value);
    return "$" + values.length;
  };
  const where = ["p.published=1"];
  if (view !== "saved")
    where.push("(nullif(d.category,'') IS NULL OR ac.path IS NOT NULL)");
  if (search) {
    const pattern = search.replace(/[!%_]/g, "!$&");
    where.push(
      `lower(p.title || ' ' || p.description || ' ' || coalesce(aw.display_name,pr.name,'') || ' ' || coalesce(ak.language,'') || ' ' || coalesce(aw.handle,'') || ' ' || coalesce(ac.name,'') || ' ' || replace(replace(coalesce(d.category,''),'-',' '),'/',' ')) LIKE lower(${param("%" + pattern + "%")}) ESCAPE '!'`,
    );
  }
  if (category)
    where.push(
      categoryRows.some((row) => row.path === category)
        ? "(" +
            termsFor(category, categoryRows)
              .map(
                (term) =>
                  `(d.category=${param(term)} OR d.category LIKE ${param(term + "/%")})`,
              )
              .join(" OR ") +
            ")"
        : "1=0",
    );
  if (view === "saved")
    where.push(
      "p.id IN (SELECT product FROM saved WHERE member=" + param(user.id) + ")",
    );
  if (f.kind) where.push("coalesce(d.kind,'digital')=" + param(f.kind));
  if (f.language) where.push("ak.language=" + param(f.language));
  if (f.verified) where.push("aw.verified=1");
  where.push(...priceConditions(f, param));
  if (sponsored) {
    where.push(`EXISTS (SELECT 1 FROM ak_promotions promo
      WHERE promo.product=p.id AND promo.owner=p.owner AND promo.status IN ('active','ending')
      AND promo.paid_until>${param(now)}
      AND ((promo.provider='momo' AND promo.mode=${param(mode)}) OR
           (promo.provider='stripe' AND promo.mode=${param(/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY) ? "live" : "test")})))
      AND NOT EXISTS (SELECT 1 FROM ak_wallets w WHERE w.member=p.owner AND w.suspended=1)`);
  }
  const order =
    sort === "recent"
      ? ""
      : "CASE WHEN ak.slug IS NULL THEN 1 ELSE 0 END,p.price " +
        (sort === "highest" ? "DESC" : "ASC") +
        ",";
  return [
    `SELECT ${columns} FROM ${catalog} LEFT JOIN active_categories ac ON ac.path=d.category WHERE ${where.join(" AND ")} ORDER BY ${sponsored ? "random() LIMIT 2" : order + " p.created DESC,p.id" + (view === "home" ? " LIMIT 4" : "")}`,
    ...values,
  ];
}

export function sampleResults({
  category,
  categoryRows,
  search,
  filters: f,
  sort,
  view,
}) {
  const terms = termsFor(category, categoryRows);
  const items = examples.filter((item) => {
    const amount = item.options[0][2];
    const selected = categoryRows.find((c) => c.path === item.category);
    if (!selected) return false;
    return (
      (!category ||
        terms.some(
          (term) =>
            item.category === term || item.category.startsWith(term + "/"),
        )) &&
      !f.verified &&
      !f.language &&
      f.currency !== "USD" &&
      f.price !== "free" &&
      (!f.kind || item.kind === f.kind) &&
      (!f.min || amount >= Number(f.min)) &&
      (!f.max || amount <= Number(f.max)) &&
      [
        item.title,
        item.creator,
        item.category.replaceAll("-", " ").replaceAll("/", " "),
        item.description,
        selected.name,
        categoryRows.find((c) => c.path === item.category.split("/")[0])
          ?.subtitle,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  if (sort !== "recent")
    items.sort(
      (a, b) =>
        (sort === "price" ? 1 : -1) * (a.options[0][2] - b.options[0][2]),
    );
  return view === "home" ? items.slice(0, 4) : items;
}
