import { randomUUID } from "node:crypto";
import { query, transaction } from "./db";
import { requireValue as check } from "./ak-config";
import { can } from "./permissions";
import { activeCategory } from "./category-data";
import { storeKey } from "./categories";
import { storeKeys } from "./market";

export async function categoryDashboard(user) {
  check(can(user, "catalog"), "Admin access required.", 403);
  const rows = await query(`SELECT c.*,i.id AS icon,b.id AS image,
    CASE WHEN a.path IS NULL THEN 0 ELSE 1 END AS visible
    FROM categories c LEFT JOIN active_categories a ON a.path=c.path
    LEFT JOIN category_media i ON i.category=c.path AND i.kind='icon'
    LEFT JOIN category_media b ON b.category=c.path AND b.kind='image'
    ORDER BY c.position,c.name,c.path`);
  const products =
    await query(`SELECT p.id,p.title,p.published,coalesce(d.category,'') AS category,l.slug
    FROM products p JOIN details d ON d.product=p.id LEFT JOIN ak_listings l ON l.product=p.id
    ORDER BY p.title,p.id`);
  return { rows, products };
}

async function media(value, kind) {
  if (value === undefined || value === null) return value;
  check(
    typeof value === "string" && value.length <= 720000,
    "Choose an image up to 500 KB.",
  );
  try {
    const { default: sharp } = await import("sharp");
    const raw = Buffer.from(value, "base64");
    if (raw.length > 512000) throw Error();
    const img = sharp(raw, { limitInputPixels: 16000000 });
    const meta = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format)) throw Error();
    const size = kind === "icon" ? 128 : 1200;
    return (
      await img
        .rotate()
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer()
    ).toString("base64");
  } catch {
    check(
      false,
      "Upload a valid PNG, JPEG or WebP under 500 KB and 16 megapixels.",
    );
  }
}

function slugFor(name) {
  return (
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "category-" + randomUUID().slice(0, 8)
  );
}

export async function manageCategory(user, body) {
  check(can(user, "catalog"), "Admin access required.", 403);
  const { action } = body;
  if (action === "move") {
    check(
      typeof body.product === "string" &&
        typeof body.from === "string" &&
        typeof body.to === "string",
      "Select a product and destination.",
    );
    return transaction(async (run) => {
      check(
        await activeCategory(body.to, run),
        "Choose an active destination.",
      );
      const [product] = await run(
        `SELECT d.category,l.slug FROM details d LEFT JOIN ak_listings l ON l.product=d.product WHERE d.product=$1`,
        body.product,
      );
      check(
        product && (product.category || "") === body.from,
        "The assignment changed. Refresh and retry.",
        409,
      );
      // Preserve rules for listings written by an older app during rollout.
      if (product.slug)
        await run(
          "UPDATE ak_listings SET store_key=$1 WHERE product=$2 AND store_key IS NULL",
          storeKey(body.from),
          body.product,
        );
      const changed = await run(
        "UPDATE details SET category=$1 WHERE product=$2 AND coalesce(category,'')=$3 RETURNING product",
        body.to,
        body.product,
        body.from,
      );
      check(changed.length, "The assignment changed. Refresh and retry.", 409);
      return { path: body.to };
    });
  }
  const create = action === "create";
  const parent = body.parent || null;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const subtitle =
    typeof body.subtitle === "string" ? body.subtitle.trim() : "";
  const position = body.position;
  check(
    ["create", "update", "delete"].includes(action),
    "Unknown category action.",
  );
  check(!parent || typeof parent === "string", "Select a parent.");
  const path = create
    ? (parent ? parent + "/" : "") + slugFor(name)
    : body.path;
  check(
    typeof path === "string" && path.length && path.length <= 1600,
    "Choose a shorter category path.",
  );
  if (!create) check(Number.isInteger(body.version), "Refresh this category.");
  if (action !== "delete") {
    check(
      name.length > 0 && name.length <= 80 && subtitle.length <= 120,
      "Check the category name or subtitle.",
    );
    check(
      Number.isInteger(position) && position >= 0 && position <= 1000000,
      "Enter a display order between 0 and 1,000,000.",
    );
    check(
      typeof body.active === "boolean" && typeof body.featured === "boolean",
      "Choose visibility and homepage settings.",
    );
  }
  const uploads = {};
  if (action !== "delete")
    for (const kind of ["icon", "image"])
      uploads[kind] = await media(body[kind], kind);
  try {
    return await transaction(async (run) => {
      if (action === "delete") {
        check(
          !storeKeys.includes(path),
          "Deactivate this store instead of deleting it.",
          409,
        );
        const refs = await run(
          "SELECT path FROM categories WHERE parent_path=$1 OR collection=$1 UNION ALL SELECT product FROM details WHERE category=$1 LIMIT 1",
          path,
        );
        check(
          !refs.length,
          "Move assigned products and remove child or linked categories first.",
          409,
        );
        const removed = await run(
          "DELETE FROM categories WHERE path=$1 AND version=$2 RETURNING path",
          path,
          body.version,
        );
        check(removed.length, "The category changed. Refresh and retry.", 409);
        return { path: "" };
      }
      const args = [
        name,
        subtitle,
        position,
        Number(body.active),
        Number(body.featured),
        path,
      ];
      if (create) {
        if (parent)
          check(await activeCategory(parent, run), "Choose an active parent.");
        await run(
          "INSERT INTO categories(name,subtitle,position,active,featured,path,parent_path) VALUES($1,$2,$3,$4,$5,$6,$7)",
          ...args,
          parent,
        );
      } else {
        const changed = await run(
          "UPDATE categories SET name=$1,subtitle=$2,position=$3,active=$4,featured=$5,version=version+1 WHERE path=$6 AND version=$7 RETURNING path",
          ...args,
          body.version,
        );
        check(changed.length, "The category changed. Refresh and retry.", 409);
      }
      for (const [kind, content] of Object.entries(uploads)) {
        if (content === undefined) continue;
        await run(
          "DELETE FROM category_media WHERE category=$1 AND kind=$2",
          path,
          kind,
        );
        if (content)
          await run(
            "INSERT INTO category_media(id,category,kind,content) VALUES($1,$2,$3,$4)",
            randomUUID(),
            path,
            kind,
            content,
          );
      }
      return { path };
    });
  } catch (e) {
    if (e.code === "23505" || /UNIQUE constraint failed/.test(e.message))
      check(
        false,
        "This category path already exists. Choose another name.",
        409,
      );
    if (
      ["23503", "23001"].includes(e.code) ||
      /FOREIGN KEY constraint failed/.test(e.message)
    )
      check(false, "A linked category or product prevents this change.", 409);
    throw e;
  }
}
