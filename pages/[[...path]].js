import { PageIntro } from "../components/PageIntro";
import ShareHead from "../components/ShareHead";
import {
  ArrowRight,
  ChevronRight,
  Search,
  ShoppingBag,
  Store,
  Ticket,
  Wallet,
  UserRound,
  BookOpen,
} from "lucide-react";
import { Header, Footer } from "../components/Marketplace";
import { shareOrigin } from "../lib/app-origin.mjs";
import { guides, pages } from "../lib/guides";
import { activeCategory } from "../lib/category-data";
import { member } from "../lib/db";

export async function getServerSideProps({ params, req, res, query }) {
  const path = (params.path || []).join("/");
  if (
    path &&
    !Object.hasOwn(pages, path) &&
    !/^(blog|help)(\/|$)/.test(path) &&
    (await activeCategory(path))
  )
    return {
      redirect: {
        destination: "/discover?category=" + encodeURIComponent(path),
        permanent: false,
      },
    };
  const [section, kind, slug, extra] = path.split("/");
  const props = {
    section,
    term: String(query.q || ""),
    origin: shareOrigin(req.headers) || "",
    path,
  };
  const missing = { notFound: true };
  if (section === "help" || section === "blog") {
    const { default: legacy } = await import("../data/docs.json");
    if (extra !== undefined || (kind && !slug)) return missing;
    const posts = section === "blog";
    const list = posts
      ? guides.filter((g) => [60, 126, 149, 169].includes(g.id))
      : guides;
    let items = list;
    if (slug) {
      if (!posts && kind === "category") {
        if (!legacy.categories.some((c) => c.slug === slug)) return missing;
        const ids = legacy.articles
          .filter((a) => a.category === slug)
          .map((a) => a.id);
        items = list.filter((g) => ids.includes(g.id));
        if (!items.length) items = list;
      } else if (kind === (posts ? "p" : "article")) {
        const article = list.find((g) => g.slug === slug);
        const old = (posts ? legacy.posts : legacy.articles).find(
          (a) => a.slug === slug,
        );
        if (!article && !old) return missing;
        const match =
          article ||
          (posts
            ? list[legacy.posts.indexOf(old)]
            : guides.find((g) => g.id === old.id) ||
              guides.find((g) =>
                legacy.articles.some(
                  (a) => a.id === g.id && a.category === old.category,
                ),
              ));
        if (match) props.article = match;
      } else return missing;
    }
    if (!props.article)
      props.items = items
        .filter((g) =>
          (g.title + " " + g.description + " " + g.body)
            .toLowerCase()
            .includes(props.term.toLowerCase()),
        )
        .map(({ id, title, slug, description }) =>
          posts ? { title, slug, description } : { id, title, slug },
        );
  } else {
    if (
      !Object.hasOwn(pages, path) ||
      (path === "sell/3d" && process.env.SELL_3D_ENABLED === "false")
    )
      return missing;
    const [title, description, body, href, action] = pages[path];
    props.article = { title, description, body, href, action };
  }
  res.setHeader("Cache-Control", "private, no-store");
  props.user = await member(req);
  return { props };
}

const topics = [
  ["Buying & downloads", ShoppingBag, [191, 199, 193, 195]],
  ["Selling products", Store, [149, 60, 42, 126, 128, 82]],
  ["Event tickets", Ticket, [3001, 3002]],
  ["Payments & fees", Wallet, [13, 47, 66]],
  ["Account & dashboard", UserRound, [67, 74, 169]],
];

function HelpTopics({ items }) {
  const byId = new Map(items.map((g) => [g.id, g]));
  const other = items.filter(
    (g) => !topics.some(([, , ids]) => ids.includes(g.id)),
  );
  return (
    <div className="ak-topics">
      {[...topics, ["More guides", BookOpen, other.map((g) => g.id)]].map(
        ([label, Icon, ids]) => {
          const entries = ids.map((id) => byId.get(id)).filter(Boolean);
          if (!entries.length) return null;
          return (
            <section key={label}>
              <h2>
                <Icon size={20} aria-hidden="true" />
                {label}
              </h2>
              {entries.map((g) => (
                <a key={g.slug} href={"/help/article/" + g.slug}>
                  {g.title}
                  <ChevronRight size={16} aria-hidden="true" />
                </a>
              ))}
            </section>
          );
        },
      )}
    </div>
  );
}

export default function Public({
  user,
  section,
  term,
  article,
  items,
  origin,
  path,
}) {
  const blog = section === "blog";
  const title = article?.title || (blog ? "Creator stories" : "Help center");
  return (
    <div className="akiba">
      <ShareHead
        origin={origin}
        path={"/" + path}
        title={title + " | AKIBA"}
        description={
          article?.description || "Discover creator resources on AKIBA."
        }
      />
      <Header user={user} />
      <main className="ak-wrap ak-public">
        <nav aria-label="Breadcrumb">
          <a href="/">Home</a>
          <ChevronRight size={14} aria-hidden="true" />
          {article && (blog || section === "help") ? (
            <a href={"/" + section}>
              {blog ? "Creator stories" : "Help center"}
            </a>
          ) : (
            <span aria-current="page">{title}</span>
          )}
        </nav>
        {article ? (
          <article>
            <PageIntro
              title={title}
              description={article.description}
              art={
                path === "pricing" || [13, 47, 66].includes(article.id)
                  ? "wallet"
                  : [3001, 3002].includes(article.id)
                    ? "tickets"
                    : "journal"
              }
            />
            <p>{article.body}</p>
            {section === "mcp" && <code>{origin}/api/mcp</code>}
            <a className="ak-cta" href={article.href}>
              {article.action} <ArrowRight size={18} />
            </a>
          </article>
        ) : (
          <>
            <PageIntro
              title={title}
              art="journal"
              description={
                blog
                  ? "Practical ideas for building your storefront."
                  : "Find answers about buying, selling and getting paid."
              }
            >
              <form className="ak-search" role="search">
                <Search />
                <input
                  className="openui-input"
                  type="search"
                  name="q"
                  aria-label="Search guides"
                  placeholder="Search guides"
                  defaultValue={term}
                />
                <button className="ak-cta">Search</button>
              </form>
            </PageIntro>
            {!items.length && (
              <p className="ak-no-guides">
                No matching guides. <a href={"/" + section}>Clear search</a>
              </p>
            )}
            {blog ? (
              <div className="ak-articles">
                {items.map((g) => (
                  <a href={"/blog/p/" + g.slug} key={g.slug}>
                    <h2>{g.title}</h2>
                    <p>{g.description}</p>
                    <ArrowRight />
                  </a>
                ))}
              </div>
            ) : (
              <HelpTopics items={items} />
            )}
          </>
        )}
        <nav aria-label="More from AKIBA" className="ak-related">
          {Object.entries({
            about: "About",
            features: "Features",
            pricing: "Pricing",
            blog: "Stories",
            help: "Help",
          }).map(
            ([key, label]) =>
              path !== key && (
                <a href={"/" + key} key={key}>
                  {label}
                </a>
              ),
          )}
        </nav>
      </main>
      <Footer />
    </div>
  );
}
