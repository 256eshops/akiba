import Head from "next/head";
import { useMemo, useState } from "react";
import { ChevronRight, FolderTree, Plus, Star } from "lucide-react";
import { Header } from "../../components/Marketplace";
import { categoryDashboard } from "../../lib/category-admin";
import { canReview } from "../../lib/review";
import { member } from "../../lib/db";
import { categoryIndex, categoryMedia, trail } from "../../lib/categories";
import { storeKeys } from "../../lib/market";

export async function getServerSideProps({ req, res, query }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  if (!user)
    return {
      redirect: {
        destination: "/login?next=%2Fadmin%2Fcategories",
        permanent: false,
      },
    };
  if (!canReview(user)) return { notFound: true };
  const { rows, products } = await categoryDashboard(user);
  const selected = rows.find((row) => row.path === query.path) || null;
  const parent =
    rows.find((row) => row.visible && row.path === query.parent)?.path || "";
  return { props: { user, rows, products, selected, parent } };
}

const base = "/admin/categories";
const edit = (path) =>
  path ? base + "?path=" + encodeURIComponent(path) : base;
async function fileData(file) {
  if (!file?.size) return;
  if (file.size > 512000)
    throw Error("Choose images no larger than 500 KB each.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}
function MediaField({ kind, id }) {
  return (
    <label>
      {kind === "icon" ? "Icon" : "Banner image"}
      {id && (
        <span className="ca-current">
          <img src={categoryMedia(id)} alt={"Current " + kind} />
          <span>
            <input type="checkbox" name={"remove-" + kind} /> Remove
          </span>
        </span>
      )}
      <input type="file" name={kind} accept="image/jpeg,image/png,image/webp" />
    </label>
  );
}
export default function AdminCategories({
  user,
  rows,
  products,
  selected: c,
  parent,
}) {
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [product, setProduct] = useState("");
  const { label, childrenOf, byPath } = useMemo(
    () => categoryIndex(rows),
    [rows],
  );
  const counts = new Map();
  for (const p of products)
    for (const path of trail(p.category))
      counts.set(path, (counts.get(path) || 0) + 1);
  const visible = rows.filter((r) => r.visible);
  const choices = [...visible].sort((a, b) =>
    label(a.path).localeCompare(label(b.path), "en"),
  );
  const needle = filter.trim().toLowerCase();
  const paths = needle
    ? rows
        .filter((row) => label(row.path).toLowerCase().includes(needle))
        .map((r) => r.path)
    : childrenOf(c?.path || parent);
  const current = c?.path || parent;
  const linked = products.filter((p) => p.category === c?.path);
  const move = products.find((p) => p.id === product);
  const protectedCategory =
    c &&
    (storeKeys.includes(c.path) ||
      childrenOf(c.path).length ||
      linked.length ||
      rows.some((r) => r.collection === c.path));
  async function submit(request) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await request()),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Unable to save.");
      location.assign(edit(result.path));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  function save(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    submit(async () => {
      const body = {
        action: c ? "update" : "create",
        path: c?.path,
        version: c?.version,
        parent: data.get("parent"),
        name: data.get("name"),
        subtitle: data.get("subtitle"),
        position: Number(data.get("position")),
        active: data.has("active"),
        featured: data.has("featured"),
      };
      for (const kind of ["icon", "image"])
        body[kind] = data.has("remove-" + kind)
          ? null
          : await fileData(data.get(kind));
      return body;
    });
  }
  function moveProduct(e) {
    e.preventDefault();
    const to = new FormData(e.currentTarget).get("to");
    submit(() => ({
      action: "move",
      product: move.id,
      from: move.category,
      to,
    }));
  }
  return (
    <div className="akiba">
      <Head>
        <title>Manage categories | AKIBA</title>
      </Head>
      <Header user={user} reviewer view="review" />
      <main className="ak-wrap ca-page">
        <a href="/review">Marketplace review</a>
        <div className="ak-heading">
          <h1>Categories</h1>
          <a className="ak-cta" href={base}>
            <Plus size={18} />
            New category
          </a>
        </div>
        <p>
          {rows.length} categories · {visible.length} visible ·{" "}
          {visible.filter((r) => r.featured).length} featured
        </p>
        {error && (
          <p className="ca-error" role="alert">
            {error}
          </p>
        )}
        <div className="ca-grid">
          <section className="ca-box">
            <label>
              Search all categories
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Find a category or subcategory"
              />
            </label>
            <nav className="ak-trail" aria-label="Browse categories">
              <a href={base}>All</a>
              {trail(current).map((path) => (
                <span key={path}>
                  <ChevronRight size={14} />
                  <a href={edit(path)}>{byPath.get(path).name}</a>
                </span>
              ))}
            </nav>
            <div className="ca-list">
              {paths.map((path) => {
                const row = byPath.get(path),
                  count = counts.get(path) || 0;
                return (
                  <a key={path} href={edit(path)}>
                    {row.icon ? (
                      <img alt="" src={categoryMedia(row.icon)} />
                    ) : (
                      <FolderTree size={19} />
                    )}
                    <div>
                      <strong>{needle ? label(path) : row.name}</strong>
                      <small>
                        {count} product{count === 1 ? "" : "s"} ·{" "}
                        {childrenOf(path).length} subcategories
                        {!row.visible ? " · Hidden" : ""}
                      </small>
                    </div>
                    {!!row.featured && <Star size={16} fill="#ffd390" />}
                    <ChevronRight size={16} />
                  </a>
                );
              })}
              {!paths.length && (
                <p>
                  {needle ? "No matching categories." : "No subcategories yet."}
                </p>
              )}
            </div>
            {c?.visible === 1 && (
              <a
                className="ca-add"
                href={
                  base + "?parent=" + encodeURIComponent(c.path) + "#editor"
                }
              >
                + Add subcategory
              </a>
            )}
            <small>Counts include products in subcategories and drafts.</small>
          </section>
          <div className="ca-stack">
            <form
              id="editor"
              className="ca-box"
              onSubmit={save}
              key={c?.path || parent}
            >
              <h2>
                {c
                  ? "Edit " + c.name
                  : parent
                    ? "New subcategory"
                    : "New category"}
              </h2>
              {c ? (
                <p>
                  {label(c.path)} · {linked.length} directly assigned
                </p>
              ) : (
                <label>
                  Parent category
                  <select name="parent" defaultValue={parent}>
                    <option value="">None (top level)</option>
                    {choices.map((r) => (
                      <option key={r.path} value={r.path}>
                        {label(r.path)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Category name
                <input
                  name="name"
                  defaultValue={c?.name}
                  maxLength={80}
                  required
                />
              </label>
              <label>
                Short description
                <input
                  name="subtitle"
                  defaultValue={c?.subtitle}
                  maxLength={120}
                />
              </label>
              <label>
                Display order (lowest first)
                <input
                  name="position"
                  type="number"
                  min={0}
                  max={1000000}
                  defaultValue={c?.position ?? 100}
                  required
                />
              </label>
              <div className="ca-checks">
                <label>
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={c ? !!c.active : true}
                  />{" "}
                  Active
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="featured"
                    defaultChecked={!!c?.featured}
                  />{" "}
                  Feature on homepage
                </label>
              </div>
              <small>
                Deactivating a category hides its entire branch from Explore.
                Existing orders and files stay available.
              </small>
              {c?.active === 1 && !c.visible && (
                <strong>This category has a hidden parent.</strong>
              )}
              <div className="ca-media">
                <MediaField kind="icon" id={c?.icon} />
                <MediaField kind="image" id={c?.image} />
              </div>
              <small>PNG, JPEG or WebP · 500 KB per image</small>
              <div className="ca-checks">
                <button type="submit" disabled={busy} className="ak-cta">
                  {c ? "Save changes" : "Create category"}
                </button>
                {c && !protectedCategory && (
                  <button
                    className="ca-delete"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm("Delete " + c.name + "? This cannot be undone.")
                      )
                        submit(() => ({
                          action: "delete",
                          path: c.path,
                          version: c.version,
                        }));
                    }}
                  >
                    Delete empty category
                  </button>
                )}
              </div>
              {!!protectedCategory && (
                <small>
                  Deletion is locked for stores, linked categories, and
                  categories with products or children.
                </small>
              )}
            </form>
            <form className="ca-box" onSubmit={moveProduct} id="products">
              <h2>Move a product</h2>
              {products.length ? (
                <>
                  <label>
                    Product
                    <select
                      value={product}
                      onChange={(e) => setProduct(e.target.value)}
                      required
                    >
                      <option value="">Choose a product</option>
                      {[
                        ...linked,
                        ...products.filter((p) => !linked.includes(p)),
                      ].map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                          {!p.published ? " (draft)" : ""} ·{" "}
                          {label(p.category) || "Unassigned"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {move && (
                    <>
                      <label>
                        Destination
                        <select
                          key={move.id}
                          required
                          name="to"
                          defaultValue={
                            c?.path !== move.category && c?.visible
                              ? c.path
                              : ""
                          }
                        >
                          <option value="">Choose category</option>
                          {choices
                            .filter((r) => r.path !== move.category)
                            .map((r) => (
                              <option key={r.path} value={r.path}>
                                {label(r.path)}
                              </option>
                            ))}
                        </select>
                      </label>
                      {move.slug && (
                        <small>
                          Mobile Money products stay in the same store to
                          preserve licence and delivery rules.
                        </small>
                      )}
                      <button type="submit" disabled={busy} className="ak-cta">
                        Move product
                      </button>
                    </>
                  )}
                </>
              ) : (
                <p>Products will appear here after a seller saves a listing.</p>
              )}
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
