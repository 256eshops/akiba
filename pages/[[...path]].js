import ShareHead from "../components/ShareHead";
import { ArrowRight, Search } from "lucide-react";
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
        .map(({ title, slug, description }) => ({ title, slug, description }));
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
        <nav>
          <a href="/">AKIBA</a>
          <a href="/about">About</a>
          <a href="/features">Features</a>
          <a href="/pricing">Pricing</a>
          <a href="/blog">Stories</a>
          <a href="/help">Help</a>
        </nav>
        {article ? (
          <article>
            <h1>{title}</h1>
            <h2>{article.description}</h2>
            <p>{article.body}</p>
            {section === "mcp" && <code>{origin}/api/mcp</code>}
            <a className="ak-cta" href={article.href}>
              {article.action} <ArrowRight size={18} />
            </a>
          </article>
        ) : (
          <>
            <h1>{title}</h1>
            <form className="ak-search">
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
            {!items.length && (
              <p>
                No matching guides. <a href={"/" + section}>Clear search</a>
              </p>
            )}
            <div className="ak-articles">
              {items.map((g) => (
                <a
                  href={(blog ? "/blog/p/" : "/help/article/") + g.slug}
                  key={g.slug}
                >
                  <h2>{g.title}</h2>
                  <p>{g.description}</p>
                  <ArrowRight />
                </a>
              ))}
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
