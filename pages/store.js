import { query, member } from "../lib/db";
export async function getServerSideProps({ req, res, query: q }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  const view = String(q.view || "discover"),
    id = String(q.id || ""),
    search = String(q.query || "");
  if (!user && !["signup", "login", "discover", "product"].includes(view))
    return { redirect: { destination: "/login", permanent: false } };
  let rows = [];
  const fields = "id,title,description,price";
  if (view === "discover")
    rows = await query(
      "SELECT " +
        fields +
        " FROM products WHERE published=1 AND lower(title || description) LIKE lower($1) ORDER BY created DESC",
      "%" + search + "%",
    );
  if (view === "library")
    rows = await query(
      "SELECT id,title,body,amount AS price FROM products JOIN orders ON product=id WHERE member=$1 ORDER BY orders.created DESC",
      user.id,
    );
  if (["dashboard", "sales"].includes(view))
    rows = await query(
      "SELECT title,amount AS price,orders.created FROM products JOIN orders ON product=id WHERE owner=$1 ORDER BY orders.created DESC",
      user.id,
    );
  if (view === "products")
    rows = await query(
      "SELECT " +
        fields +
        ",published FROM products WHERE owner=$1 ORDER BY created DESC",
      user.id,
    );
  if (view === "edit" && id !== "new")
    rows = await query(
      "SELECT * FROM products WHERE id=$1 AND owner=$2",
      id,
      user.id,
    );
  if (view === "product" || view === "checkout")
    rows = await query(
      "SELECT " + fields + ",owner FROM products WHERE id=$1 AND published=1",
      id,
    );
  if (
    !rows.length &&
    (view === "product" ||
      view === "checkout" ||
      (view === "edit" && id !== "new"))
  )
    return { notFound: true };
  return {
    props: {
      user,
      rows,
      view,
      id,
      search,
      product: String(q.product || ""),
      demo: !process.env.VERCEL && process.env.DEMO_CHECKOUT === "1",
      paid: !!process.env.STRIPE_SECRET_KEY,
    },
  };
}
const money = (n) => "$" + (n / 100).toFixed(2);
export default function Store({
  user,
  rows,
  view,
  id,
  search,
  product,
  demo,
  paid,
}) {
  const [p = {}] = rows,
    signup = view === "signup",
    selling = view === "products";
  return (
    <div className="store bg-gray min-h-screen">
      <nav className="flex items-center gap-5 flex-wrap border-b bg-white px-[5vw] py-5">
        <a href="/" className="mr-auto">
          <img width="164" src="/images/logo.svg" alt="Gumroad" />
        </a>
        <a href="/discover">Discover</a>
        {user ? (
          <>
            <a href="/dashboard">Dashboard</a>
            <a href="/products">Products</a>
            <a href="/sales">Sales</a>
            <a href="/library">Library</a>
            <form method="post" action="/api/logout">
              <button>Log out</button>
            </form>
          </>
        ) : (
          <>
            <a href="/login">Log in</a>
            <a className="btn" href="/signup">
              Start selling
            </a>
          </>
        )}
      </nav>
      <main className="max-w-6xl mx-auto p-6 md:p-14">
        {(signup || view === "login") && (
          <form
            className="max-w-lg mx-auto"
            method="post"
            action={"/api/" + view}
          >
            <h1>{signup ? "Start selling" : "Log in"}</h1>
            <input type="hidden" name="product" value={product} />
            <input
              required
              name="email"
              type="email"
              placeholder="Email address"
            />
            <input
              required
              minLength={8}
              type="password"
              name="password"
              placeholder="Password (8+ characters)"
            />
            <button>{signup ? "Create account" : "Log in"}</button>
            <a
              className="underline"
              href={
                (signup ? "/login" : "/signup") +
                "?product=" +
                encodeURIComponent(product)
              }
            >
              {signup ? "Already have an account? Log in" : "Create an account"}
            </a>
          </form>
        )}
        {["dashboard", "sales"].includes(view) && (
          <>
            <h1>{view === "dashboard" ? "Dashboard" : "Sales"}</h1>
            <section className="border bg-yellow p-8 rounded mb-8">
              Total sales · {rows.length}
              <div className="text-5xl my-5">
                {money(rows.reduce((a, b) => a + b.price, 0))}
              </div>
              <a className="underline" href="/products/new">
                Create a product →
              </a>
            </section>
            {rows.map((r, i) => (
              <div className="border-b py-4" key={i}>
                {new Date(Number(r.created)).toISOString().slice(0, 10)} ·{" "}
                {r.title} · {money(r.price)}
              </div>
            ))}
          </>
        )}
        {view === "edit" && (
          <form action="/api/save" method="post">
            <h1>{p.id ? "Edit product" : "New product"}</h1>
            <input type="hidden" name="id" value={p.id || ""} />
            <input
              name="title"
              required
              defaultValue={p.title}
              placeholder="Name"
            />
            <input
              name="price"
              type="number"
              min="0"
              step=".01"
              required
              defaultValue={(p.price || 0) / 100}
              aria-label="Price in USD"
            />
            <textarea
              name="description"
              defaultValue={p.description}
              placeholder="Public description"
            />
            <textarea
              required
              rows={8}
              name="body"
              defaultValue={p.body}
              placeholder="Content delivered after purchase"
            />
            <label>
              <input
                type="checkbox"
                name="published"
                defaultChecked={!!p.published}
              />{" "}
              Published
            </label>
            <button>Save product</button>
          </form>
        )}
        {["product", "checkout"].includes(view) && (
          <article className="border bg-white rounded overflow-hidden">
            <div className="bg-pink p-10">
              <h1>{p.title}</h1>
              {money(p.price)}
            </div>
            <div className="p-10 grid gap-8">
              <p className="whitespace-pre-wrap">{p.description}</p>
              {user?.id === p.owner ? (
                <a href={"/products/" + id}>Edit product →</a>
              ) : !user ? (
                <a className="btn" href={"/login?product=" + id}>
                  Log in to buy
                </a>
              ) : view === "product" ? (
                <a className="btn" href={"/checkout?id=" + id}>
                  I want this!
                </a>
              ) : (
                <form method="post" action="/api/buy">
                  <input type="hidden" name="id" value={id} />
                  <button disabled={!!p.price && !demo && !paid}>
                    {!p.price
                      ? "Get for free"
                      : demo
                        ? "Simulate payment"
                        : paid
                          ? "Pay " + money(p.price)
                          : "Payments unavailable"}
                  </button>
                </form>
              )}
            </div>
          </article>
        )}
        {["products", "discover", "library"].includes(view) && (
          <>
            <h1 className="capitalize">{view}</h1>
            {selling && (
              <a className="btn inline-block" href="/products/new">
                New product
              </a>
            )}
            {view === "discover" && (
              <form action="/discover">
                <input
                  type="search"
                  name="query"
                  placeholder="Search marketplace ..."
                  defaultValue={search}
                />
              </form>
            )}
            <div className="grid gap-6 mt-8 sm:grid-cols-2 lg:grid-cols-3">
              {!rows.length && (
                <p>
                  {selling
                    ? "Create your first product."
                    : view === "library"
                      ? "Your purchases will appear here."
                      : "No matching products."}
                </p>
              )}
              {rows.map((r, i) => (
                <article
                  key={r.id}
                  className="border rounded overflow-hidden bg-white"
                >
                  <h2
                    className={
                      "text-2xl p-6 border-b " +
                      ["bg-pink", "bg-yellow", "bg-purple"][i % 3]
                    }
                  >
                    {r.title}
                  </h2>
                  <div className="grid gap-4 p-6">
                    <b>{money(r.price)}</b>
                    <p className="whitespace-pre-wrap break-words">
                      {r.body || r.description}
                    </p>
                    {selling && (
                      <a className="underline" href={"/products/" + r.id}>
                        Edit {r.published ? "" : "draft"}
                      </a>
                    )}
                    {view !== "library" && r.published !== 0 && (
                      <a className="btn" href={"/l/" + r.id}>
                        View product
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
