import { query } from "./db";
import { databaseConfigured } from "./database-config.mjs";

export async function activeCategory(path, run = query) {
  if (!path || !databaseConfigured()) return false;
  return (
    (await run("SELECT 1 FROM active_categories WHERE path=$1", path))
      .length === 1
  );
}

export async function publicCategories() {
  if (!databaseConfigured()) return [];
  const rows =
    await query(`SELECT c.path,c.name,c.subtitle,c.featured,c.collection,i.id AS icon,b.id AS image
    FROM active_categories c
    LEFT JOIN category_media i ON i.category=c.path AND i.kind='icon'
    LEFT JOIN category_media b ON b.category=c.path AND b.kind='image'
    ORDER BY c.position,c.name,c.path`);
  // Omit empty optional values from the public page payload.
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([, v]) => !!v)),
  );
}
