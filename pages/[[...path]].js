import fs from "node:fs";
import Head from "next/head";
import Script from "next/script";
import meta from "../data/meta.json";
import docs from "../data/docs.json";
import taxonomy from "../data/taxonomy.json";
import { member } from "../lib/db";
export async function getServerSideProps({ params, req, res, query }) {
  const path = (params.path || []).join("/");
  if (taxonomy.includes(path))
    return {
      redirect: {
        destination: "/discover?category=" + encodeURIComponent(path),
        permanent: false,
      },
    };
  const [section, kind, slug, extra] = path.split("/");
  const help = section === "help",
    blog = section === "blog";
  const name =
    path === "sell/3d" ? "sell_3d" : path.replaceAll("-", "_") || "about";
  const missing = { notFound: true };
  if (!Object.hasOwn(meta, name) && !help && !blog && path !== "mcp")
    return missing;
  if (name === "sell_3d" && process.env.SELL_3D_ENABLED === "false")
    return missing;
  const signedIn = !!(req.cookies.session && (await member(req)));
  res.setHeader("Cache-Control", "private, no-store");
  let info = meta[name],
    html = "",
    groups = [];
  if (help || blog) {
    const entries = help ? docs.articles : docs.posts;
    const category =
      help &&
      kind === "category" &&
      docs.categories.find((c) => c.slug === slug);
    if (
      extra ||
      (kind && (!slug || (!category && kind !== (help ? "article" : "p"))))
    )
      return missing;
    if (slug && !category) {
      const article = entries.find((a) => a.slug === slug);
      if (!article) return missing;
      info = article;
      html = fs.readFileSync(
        "data/" + section + "/" + article.slug + ".html",
        "utf8",
      );
    } else {
      info = {
        title:
          category?.title || (help ? "Gumroad Help Center" : "Gumroad Blog"),
      };
      const term = String(query.q || "").toLowerCase();
      groups = (
        category
          ? [category]
          : help
            ? docs.categories
            : [{ title: "Latest posts" }]
      )
        .map((c) => ({
          ...c,
          items: entries.filter(
            (a) =>
              a.category === c.slug &&
              (a.title + " " + (a.description || ""))
                .toLowerCase()
                .includes(term),
          ),
        }))
        .filter((g) => g.items.length);
    }
  } else if (path === "mcp") {
    info = { title: "Gumroad MCP" };
  } else {
    html = fs.readFileSync("content/" + name + ".html", "utf8");
    if (signedIn)
      html = html.replace(
        /<a href="\/login"[^>]*>Log in<\/a>\s*<a href="\/signup"([^>]*)>Start selling<\/a>/g,
        '<a href="/dashboard"$1>Dashboard</a>',
      );
    const payout = Number(process.env.PREV_WEEK_PAYOUT_USD);
    html = html
      .replace(
        "__PAYOUT__",
        Number.isFinite(payout)
          ? "$" + payout.toLocaleString("en-US")
          : "$3,129,297",
      )
      .replace(
        "The amount of income earned by Gumroad digital entrepreneurs last week.",
        Number.isFinite(payout)
          ? "The amount of income earned by Gumroad digital entrepreneurs last week."
          : "Weekly creator earnings example from the original Gumroad site.",
      );
  }
  const origin =
    process.env.APP_URL ||
    (process.env.VERCEL_URL
      ? "https://" + process.env.VERCEL_URL
      : "http://localhost:3000");
  return {
    props: {
      info,
      groups,
      section,
      html,
      signedIn,
      canonical: origin + "/" + (path || "about"),
      marketing: !!meta[name],
      term: String(query.q || ""),
    },
  };
}
export default function Public({
  info,
  groups,
  section,
  html,
  signedIn,
  canonical,
  marketing,
  term,
}) {
  const help = section === "help";
  return (
    <>
      <Head>
        <title>{info.title}</title>
        <link rel="canonical" href={canonical} />
        <meta name="description" content={info.description || info.title} />
        <meta property="og:title" content={info.title} />
        <meta
          property="og:description"
          content={info.description || info.title}
        />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="website" />
      </Head>
      {[
        "pricing",
        "terms",
        "privacy",
        "prohibited",
        "dpa",
        "features",
      ].includes(section) && (
        <div className="text-center text-sm bg-yellow p-2">
          Original Gumroad reference page. This independent installation does
          not provide Gumroad’s merchant-of-record or tax remittance services.
        </div>
      )}
      {marketing ? (
        <>
          <div
            className="overflow-clip bg-white text-black dark:bg-black dark:text-white leading-relaxed"
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: html }}
          />
          <Script src="/player.js" />
        </>
      ) : (
        <div className="store">
          <nav className="flex gap-5 items-center flex-wrap p-5 border-b">
            <a href="/" className="mr-auto">
              <img width="158" src="/images/logo.svg" alt="Gumroad" />
            </a>
            <a href="/blog">Blog</a>
            <a href="/help">Help</a>
            <a href={signedIn ? "/dashboard" : "/login"}>
              {signedIn ? "Dashboard" : "Log in"}
            </a>
          </nav>
          <main className="max-w-4xl mx-auto p-8">
            <h1>{info.title}</h1>
            {html ? (
              <article
                className="article"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : section === "mcp" ? (
              <article className="article">
                <p>
                  Connect a Model Context Protocol client using Streamable HTTP.
                  This public server provides read-only access to product
                  discovery and the Help Center.
                </p>
                <code>{new URL("/api/mcp", canonical).href}</code>
                <h2>Available tools</h2>
                <ul>
                  <li>discover — search published products</li>
                  <li>search_help — find articles</li>
                  <li>read_help — read an article by slug</li>
                </ul>
              </article>
            ) : (
              <>
                <form action={"/" + section}>
                  <input
                    name="q"
                    type="search"
                    defaultValue={term}
                    placeholder={help ? "Search help articles" : "Search posts"}
                  />
                </form>
                {!groups.length && <p>No matches found.</p>}
                {groups.map((g) => (
                  <section key={g.title} className="my-8">
                    <h2 className="text-3xl mb-4">
                      {g.slug ? (
                        <a href={"/help/category/" + g.slug}>{g.title}</a>
                      ) : (
                        g.title
                      )}
                    </h2>
                    {g.items.map((a) => (
                      <a
                        className="block border-t py-3 hover:underline"
                        key={a.slug}
                        href={(help ? "/help/article/" : "/blog/p/") + a.slug}
                      >
                        {a.title} →
                      </a>
                    ))}
                  </section>
                ))}
              </>
            )}
          </main>
        </div>
      )}
    </>
  );
}
