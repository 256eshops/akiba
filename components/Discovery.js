import { useCategories } from "./CategoryContext";
import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  SlidersHorizontal,
  X,
  Search,
  LayoutGrid,
  Layers,
  ArrowUpRight,
  ChevronDown,
  BookOpen,
  Library,
  Feather,
  ScrollText,
  PanelsTopLeft,
  BookMarked,
  PenLine,
  Music,
  Drum,
  AudioLines,
  Mic,
  Camera,
  UserRound,
  Film,
  Sprout,
  Milk,
  Egg,
  Tractor,
  House,
  Building2,
  Armchair,
  Calculator,
  Files,
  NotebookPen,
  GraduationCap,
} from "lucide-react";
import { categoryMedia, kindLabels, trail } from "../lib/categories";
import { storeKeys } from "../lib/market";
import { languages } from "../lib/uganda";

function courseLink(path, category) {
  return category === "scholar"
    ? path
    : path + "?category=" + encodeURIComponent(category);
}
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

const symbols = new Map([
  ["books/fiction", BookOpen],
  ["books/nonfiction", Library],
  ["books/poetry", Feather],
  ["books/short-stories", ScrollText],
  ["comics-and-graphic-novels", PanelsTopLeft],
  ["fiction-books", BookMarked],
  ["writing-and-publishing", PenLine],
  ["beats/instrumentals", Music],
  ["beats/drum-kits", Drum],
  ["beats/sample-packs", AudioLines],
  ["beats/songs", Mic],
  ["shots/stock-photos", Camera],
  ["shots/presets", SlidersHorizontal],
  ["shots/portraits", UserRound],
  ["shots/video-footage", Film],
  ["shamba/crop-farming", Sprout],
  ["shamba/livestock", Milk],
  ["shamba/poultry", Egg],
  ["shamba/agribusiness", Tractor],
  ["build/house-plans", House],
  ["build/commercial-plans", Building2],
  ["build/interiors", Armchair],
  ["build/bills-of-quantities", Calculator],
  ["scholar/study-guides", BookOpen],
  ["scholar/past-papers", Files],
  ["scholar/lecture-notes", NotebookPen],
  ["scholar/revision-courses", GraduationCap],
]);

export function Artwork({ row = {}, style }) {
  const image = row.image || row.icon;
  if (image)
    return <img src={categoryMedia(image)} alt="" className="ex-upload" />;
  if (!storeKeys.includes(style))
    return <Layers size={42} aria-hidden="true" />;
  return (
    <img
      src={"/images/collections/" + style + ".webp"}
      alt=""
      className="ex-print"
    />
  );
}

function CategoryRail({ sections, selected, link, directory }) {
  const rail = useRef(null);
  useEffect(() => {
    const el = rail.current,
      tab = el.querySelector("[aria-current]");
    if (tab)
      el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [selected]);
  return (
    <nav className="ex-rail" aria-label="Marketplace categories">
      <div ref={rail}>
        {[{ path: "", name: "All" }, ...sections].map(({ path, name }) => (
          <a
            key={path}
            href={link(path)}
            aria-current={path === selected ? "page" : undefined}
          >
            {name}
          </a>
        ))}
      </div>
      <a href={directory} aria-label="All categories" title="All categories">
        <LayoutGrid size={18} />
        <span>All categories</span>
      </a>
    </nav>
  );
}

function Topics({ paths, category, link }) {
  const [expanded, setExpanded] = useState(false);
  const { byPath, categoryName } = useCategories();
  if (!paths.length) return null;
  return (
    <section className="ex-topics">
      <div className="ex-title">
        <h2>
          {category === "books" ? "Browse by genre" : "Browse by category"}
        </h2>
        {paths.length > 4 && (
          <button
            type="button"
            aria-controls="topics"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show less" : "See all " + paths.length}
            <ChevronDown size={16} />
          </button>
        )}
      </div>
      <div id="topics" className={expanded ? "ex-expanded" : ""}>
        {paths.map((path) => {
          const row = byPath.get(path),
            custom = row.icon || row.image;
          const Icon = symbols.get(path) || Layers;
          return (
            <a key={path} href={link(path)}>
              <span>
                {custom ? (
                  <img src={categoryMedia(custom)} alt="" loading="lazy" />
                ) : (
                  <Icon size={23} strokeWidth={1.7} />
                )}
              </span>
              {categoryName(path)}
            </a>
          );
        })}
      </div>
    </section>
  );
}

export function Browse({ category, query, sort, filters, showCategories }) {
  const [term, setTerm] = useState("");
  const link = (path) => url({ ...filters, query, sort, category: path });
  const directory = url({
    ...filters,
    query,
    sort,
    category,
    categories: "all",
  });
  const {
    rows,
    byPath,
    categoryName,
    childrenOf,
    categoryPaths,
    styleFor,
    label,
  } = useCategories();
  const sections = rows.filter((row) => row.featured);
  const current = byPath.get(category);
  const parents = trail(category).slice(0, -1);
  const style = styleFor(category);
  const search = term.toLowerCase().trim();
  if (showCategories) {
    const matches = search
      ? categoryPaths.filter((path) =>
          label(path).toLowerCase().includes(search),
        )
      : childrenOf();
    return (
      <section className="ex-directory">
        <div className="ex-title">
          <h1>All categories</h1>
          <a href={link(category)}>
            Close <X size={17} />
          </a>
        </div>
        <label>
          <Search size={18} />
          <input
            type="search"
            placeholder="Find a category"
            aria-label="Find a category"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        <div className="ex-directory-list">
          {matches.map((path) => {
            const row = byPath.get(path),
              image = row.icon || row.image;
            return (
              <a key={path} href={link(path)}>
                {image && (
                  <img
                    className="category-thumb"
                    loading="lazy"
                    src={categoryMedia(image)}
                    alt=""
                  />
                )}
                {search ? label(path) : categoryName(path)}
                <ChevronRight size={16} />
              </a>
            );
          })}
          {!matches.length && <p role="status">No matching categories</p>}
        </div>
      </section>
    );
  }
  if (!current && !query && !Object.values(filters).some(Boolean))
    return (
      <section className="ex-collections">
        <div className="ex-title">
          <h1>Explore</h1>
          <a href={directory}>
            All categories <ArrowUpRight size={17} />
          </a>
        </div>
        <nav aria-label="Featured categories">
          {sections.map((row) => (
            <a href={link(row.path)} key={row.path}>
              <span>
                <Artwork row={row} style={styleFor(row.path)} />
              </span>
              {row.name}
            </a>
          ))}
        </nav>
      </section>
    );
  const paths = [
    ...new Set([
      ...childrenOf(category),
      ...rows
        .filter((row) => row.collection === category)
        .map((row) => row.path),
    ]),
  ];
  const selected =
    sections.find((row) => row.path === category || parents.includes(row.path))
      ?.path ||
    style ||
    category;
  return (
    <>
      <CategoryRail {...{ sections, selected, link, directory }} />
      {current ? (
        <>
          <section className="ex-cover">
            <div>
              <nav aria-label="Category path">
                <a href={link("")}>Explore</a>
                {parents.map((path) => (
                  <span key={path}>
                    <ChevronRight size={13} />
                    <a href={link(path)}>{categoryName(path)}</a>
                  </span>
                ))}
              </nav>
              <h1 className={current.name.length > 12 ? "ex-long" : ""}>
                {current.name}
              </h1>
              {current.subtitle && <p>{current.subtitle}</p>}
            </div>
            <Artwork row={current} style={style} />
          </section>
          {style === "scholar" && (
            <nav aria-label="Scholar courses" className="sc-entry">
              <a href={courseLink("/scholar", category)}>
                <GraduationCap size={21} />
                Browse courses <ChevronRight size={16} />
              </a>
              <a href={courseLink("/scholar/new", category)}>
                Create course <ArrowUpRight size={16} />
              </a>
            </nav>
          )}
          {!query && <Topics {...{ paths, category, link }} />}
        </>
      ) : (
        <h1 className="ex-search-title">Explore</h1>
      )}
    </>
  );
}

export function Filters({ filters, category, query, sort }) {
  const panel = useRef(null);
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
    <>
      <button
        type="button"
        className="ex-filter-button"
        aria-label={
          "Filters" + (active.length ? ", " + active.length + " applied" : "")
        }
        aria-haspopup="dialog"
        onClick={() => panel.current.showModal()}
      >
        <SlidersHorizontal size={20} />
        <span>Filters</span>
        {!!active.length && <b>{active.length}</b>}
      </button>
      <dialog
        ref={panel}
        className="ak-refine ex-dialog"
        aria-labelledby="filter-title"
        onClick={(e) => {
          if (e.target === panel.current) panel.current.close();
        }}
      >
        <div>
          <div className="ex-title">
            <h2 id="filter-title">Filters</h2>
            <button
              type="button"
              aria-label="Close filters"
              onClick={() => panel.current.close()}
            >
              <X size={21} />
            </button>
          </div>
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
        </div>
      </dialog>
      {!!active.length && (
        <div className="ak-filters ex-active">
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
    </>
  );
}
