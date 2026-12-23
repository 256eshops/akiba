import { useCategories } from "./CategoryContext";
import { useState } from "react";
import { ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { categoryMedia, kindLabels, trail } from "../lib/categories";
import { languages } from "../lib/uganda";

function url(values) {
  const params = new URLSearchParams(
    Object.entries(values).filter(([, value]) => value),
  );
  return params.size ? "/discover?" + params : "/discover";
}

export function Hidden({ values }) {
  return Object.entries(values).map(([key, value]) =>
    value ? <input type="hidden" name={key} value={value} key={key} /> : null,
  );
}

export function Browse({ category, query, sort, filters, showCategories }) {
  const [term, setTerm] = useState("");
  const link = (path) => url({ ...filters, query, sort, category: path });
  const { rows, byPath, categoryName, childrenOf, categoryPaths } =
    useCategories();
  const children = childrenOf(category);
  const sections = rows
    .filter((row) => row.featured)
    .map((row) => ({ key: row.path, title: row.name }));
  const current = byPath.get(category);
  const local = {
    matches: rows
      .filter((row) => row.collection === category)
      .map((row) => row.path),
  };
  function thumb(path) {
    const row = byPath.get(path),
      id = row?.icon || row?.image;
    return id ? (
      <img
        className="category-thumb"
        loading="lazy"
        src={categoryMedia(id)}
        alt=""
      />
    ) : null;
  }

  const roots = childrenOf().filter(
    (path) => !sections.some((s) => s.key === path),
  );
  const search = term.toLowerCase().trim();
  const labels = (path) => trail(path).map(categoryName).join(" / ");
  const matches = search
    ? categoryPaths.filter((path) =>
        labels(path).toLowerCase().includes(search),
      )
    : roots;
  return (
    <>
      <nav className="ak-filters" aria-label="Marketplace categories">
        {[{ key: "", title: "All" }, ...sections].map((s) => (
          <a
            href={link(s.key)}
            key={s.key}
            aria-current={
              s.key === category && !showCategories ? "page" : undefined
            }
          >
            {s.title}
          </a>
        ))}
        <a
          href={url({
            ...filters,
            query,
            sort,
            category,
            categories: showCategories ? "" : "all",
          })}
          aria-expanded={showCategories}
        >
          {showCategories ? "Hide categories" : "All categories"}
        </a>
      </nav>
      {showCategories && (
        <section className="ak-directory">
          <label>
            Find a category
            <input
              type="search"
              placeholder="Try photography, Figma or farming"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <div className="ak-paths">
            {matches.map((path) => (
              <a key={path} href={link(path)}>
                {thumb(path)}
                {search ? labels(path) : categoryName(path)}
                <ChevronRight size={16} />
              </a>
            ))}
            {!matches.length && <p>No matching categories</p>}
          </div>
        </section>
      )}
      {current && (
        <section className="ak-directory">
          {current.image && (
            <img
              className="category-banner"
              alt=""
              src={categoryMedia(current.image)}
            />
          )}
          <nav className="ak-trail" aria-label="Category path">
            <a href={url({ ...filters, query, sort, categories: "all" })}>
              Categories
            </a>
            {trail(category).map((path) => (
              <span key={path}>
                <ChevronRight size={15} />
                <a
                  aria-current={category === path ? "page" : undefined}
                  href={link(path)}
                >
                  {categoryName(path)}
                </a>
              </span>
            ))}
          </nav>
          {current.subtitle && <p>{current.subtitle}</p>}
          {!!(children.length || local?.matches.length) && (
            <>
              <h3>Subcategories</h3>
              <div className="ak-paths ak-subpaths">
                {[...children, ...(local?.matches || [])].map((path) => (
                  <a href={link(path)} key={path}>
                    {thumb(path)}
                    {categoryName(path)}
                    <ChevronRight size={16} />
                  </a>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

export function Filters({ filters, category, query, sort }) {
  const [currency, setCurrency] = useState(filters.currency);
  const [price, setPrice] = useState(filters.price);
  const [min, setMin] = useState(filters.min);
  const [max, setMax] = useState(filters.max);
  const current = { category, query, sort };
  const active = Object.entries(filters).filter(([, v]) => v);
  const chip = {
    kind: kindLabels[filters.kind],
    verified: "Verified sellers",
    min: "From " + filters.min,
    max: "Up to " + filters.max,
    price: filters.price === "free" ? "Free" : "Paid",
  };
  function changeRange(set, value) {
    if (!currency && value) setCurrency("UGX");
    set(value);
  }
  const invalid = price !== "free" && min && max && +min > +max;
  return (
    <div className="ak-refine">
      <details>
        <summary>
          <SlidersHorizontal size={18} /> Filters{" "}
          {active.length > 0 && "(" + active.length + ")"}
        </summary>
        <form method="get" action="/discover">
          <Hidden values={current} />
          <label>
            Product type
            <select name="kind" defaultValue={filters.kind}>
              <option value="">All types</option>
              {Object.entries(kindLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select name="language" defaultValue={filters.language}>
              <option value="">All languages</option>
              {languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            Price
            <select
              name="price"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            >
              <option value="">Any price</option>
              <option value="free">Free</option>
              <option value="paid">Paid</option>
            </select>
          </label>
          <label>
            Currency
            <select
              name="currency"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setMin("");
                setMax("");
              }}
            >
              <option value="">All currencies</option>
              <option>UGX</option>
              <option>USD</option>
            </select>
          </label>
          {price !== "free" && (
            <>
              <label>
                Min {currency || "(UGX)"}
                <input
                  name="min"
                  type="number"
                  min="0"
                  step={currency === "USD" ? ".01" : "1"}
                  placeholder="0"
                  value={min}
                  onChange={(e) => changeRange(setMin, e.target.value)}
                />
              </label>
              <label>
                Max {currency || "(UGX)"}
                <input
                  name="max"
                  type="number"
                  min="0"
                  step={currency === "USD" ? ".01" : "1"}
                  placeholder="Any"
                  value={max}
                  onChange={(e) => changeRange(setMax, e.target.value)}
                />
              </label>
            </>
          )}
          <label className="ak-verified">
            <input
              type="checkbox"
              value="1"
              name="verified"
              defaultChecked={!!filters.verified}
            />{" "}
            Verified sellers only
          </label>
          {invalid && (
            <p role="alert">Maximum price must be at least the minimum.</p>
          )}
          <div>
            <button type="submit" disabled={!!invalid} className="ak-cta">
              Apply filters
            </button>{" "}
            <a href={url(current)}>Reset filters</a>
          </div>
        </form>
      </details>
      {!!active.length && (
        <div className="ak-filters">
          {active.map(([key, value]) => (
            <a
              key={key}
              href={url({
                ...current,
                ...filters,
                [key]: "",
                ...(key === "currency" ? { min: "", max: "" } : {}),
              })}
              aria-label={"Remove " + (chip[key] || value)}
            >
              {chip[key] || value}
              <X size={14} />
            </a>
          ))}
          <a href={url(current)}>Clear filters</a>
        </div>
      )}
    </div>
  );
}
