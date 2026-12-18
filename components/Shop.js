import { useState } from "react";
import taxonomy from "../data/taxonomy.json";
import { money, unit, total } from "../lib/price";
import { Cards, Form } from "./Shared";
function Categories({ value }) {
  return (
    <select aria-label="Category" name="category" defaultValue={value}>
      <option value="">All categories</option>
      {taxonomy.map((t) => (
        <option key={t} value={t}>
          {t.replaceAll("/", " / ").replaceAll("-", " ")}
        </option>
      ))}
    </select>
  );
}
function Upload({ p }) {
  const [error, setError] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={async (e) => {
        e.preventDefault();
        const file = e.currentTarget.file.files[0];
        if (!file.size || file.size > 2097152)
          return setError("Choose a file up to 2 MB");
        const reader = new FileReader();
        reader.onload = async () => {
          const response = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: p.id,
              name: file.name,
              content: reader.result.split(",")[1],
            }),
          });
          if (response.ok) location.reload();
          else setError("Upload failed. Please try again.");
        };
        reader.readAsDataURL(file);
      }}
    >
      <h2>Product file</h2>
      {p.filename && <a href={"/api/download?id=" + p.id}>{p.filename}</a>}
      <input name="file" type="file" required />
      <button>{p.filename ? "Replace" : "Upload"} file (2 MB max)</button>
      {error}
    </form>
  );
}
function Purchase({ p, code, referrer }) {
  return (
    <Form
      action="add"
      fields={{ id: p.id, code, ref: referrer }}
      label="I want this!"
    >
      {p.variants && (
        <label>
          Version
          <select name="variant">
            {p.variants.split("\n").map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      {p.kind !== "membership" && (
        <label>
          Quantity
          <input name="qty" type="number" min="1" max="99" defaultValue="1" />
        </label>
      )}
    </Form>
  );
}
export default function Shop({
  view,
  id,
  user,
  rows,
  shared = [],
  category,
  search,
  sort,
  code,
  referrer,
  offers = [],
  paid,
  demo,
  archived,
  messages = [],
}) {
  const [p = {}] = rows;
  if (view === "discover")
    return (
      <>
        <h1>Discover</h1>
        <form className="bar" action="/discover">
          <input
            name="query"
            type="search"
            placeholder="Search marketplace ..."
            defaultValue={search}
          />
          <Categories value={category} />
          <select name="sort" defaultValue={sort}>
            <option value="recent">Newest</option>
            <option value="price">Lowest price</option>
          </select>
          <button>Search</button>
        </form>
        <div className="chips">
          {taxonomy
            .filter((t) => !t.includes("/"))
            .map((t) => (
              <a key={t} href={"/" + t}>
                {t.replaceAll("-", " ")}
              </a>
            ))}
        </div>
        <Cards rows={rows} referrer="discover" />
      </>
    );
  if (view === "products" || view === "wishlists")
    return (
      <>
        <h1>{view === "products" ? "Products" : "Wishlists"}</h1>
        {view === "products" && (
          <a className="btn" href="/products/new">
            New product
          </a>
        )}
        <Cards
          rows={rows}
          edit={view === "products"}
          wishlist={view === "wishlists"}
        />
        {!!shared.length && (
          <>
            <h2>Shared with me</h2>
            {shared.map((p) => (
              <div className="row" key={p.id + p.role}>
                {p.title} · {money(p.price)} ·{" "}
                {p.published ? "Published" : "Draft"}
                {p.role === "editor" && (
                  <a href={"/products/" + p.id + "/edit"}>Edit</a>
                )}
              </div>
            ))}
          </>
        )}
      </>
    );
  if (view === "edit")
    return (
      <>
        <h1>{p.id ? "Edit product" : "New product"}</h1>
        <Form
          className="panel pad"
          action="save"
          fields={{ id: p.id }}
          label="Save product"
        >
          <label>
            Name
            <input
              name="title"
              required
              maxLength="150"
              defaultValue={p.title}
              placeholder="Name"
            />
          </label>
          <label>
            Product type
            <select name="kind" defaultValue={p.kind}>
              <option value="digital">Digital product</option>
              <option value="ebook">E-book</option>
              <option value="course">Course or tutorial</option>
              <option value="membership">Monthly membership</option>
            </select>
          </label>
          <label>
            Price in USD
            <input
              required
              name="price"
              type="number"
              min="0"
              step=".01"
              defaultValue={(p.price || 0) / 100}
            />
          </label>
          <label>
            Category
            <Categories value={p.category} />
          </label>
          <label>
            Cover URL
            <input type="url" name="cover" defaultValue={p.cover} />
          </label>
          <label>
            Description
            <textarea
              name="description"
              defaultValue={p.description}
              placeholder="Public description"
            />
          </label>
          <label>
            Versions, one per line
            <textarea name="variants" defaultValue={p.variants} />
          </label>
          <label>
            Content
            <textarea
              name="body"
              required
              rows="6"
              defaultValue={p.body}
              placeholder="Content delivered after purchase"
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="published"
              defaultChecked={!!p.published}
            />{" "}
            Published
          </label>
          <p>Save a draft first to attach a file.</p>
        </Form>
        {p.id && <Upload p={p} />}
      </>
    );
  if (view === "product")
    return (
      <>
        <article className="panel">
          {p.cover ? (
            <img className="w-full" src={p.cover} alt="" />
          ) : (
            <div className="hero">{p.title}</div>
          )}
          <div className="product-grid">
            <div className="pad">
              <h1>{p.title}</h1>
              <a href={"/creator/" + p.owner}>{p.creator || "View creator"}</a>
              <p className="my-6 whitespace-pre-wrap">{p.description}</p>
            </div>
            <aside className="pad">
              <span className="price">
                {money(p.price)}
                {p.kind === "membership" ? "/month" : ""}
              </span>
              {user?.id === p.owner ? (
                <a href={"/products/" + id + "/edit"}>Edit product →</a>
              ) : (
                <>
                  <Purchase p={p} code={code} referrer={referrer} />
                  <Form
                    action="wishlist"
                    fields={{ id }}
                    label="Add to wishlist"
                  />
                </>
              )}
            </aside>
          </div>
        </article>
      </>
    );
  if (view === "checkout") {
    const amount = total(rows);
    return (
      <>
        <h1>Checkout</h1>
        {!rows.length ? (
          <div className="panel pad">
            Your cart is empty. <a href="/discover">Discover products →</a>
          </div>
        ) : (
          <>
            {rows.map((r) => (
              <section key={r.id + r.variant} className="panel pad">
                <h2>
                  {r.title} {r.variant}
                </h2>
                <p>
                  {money(unit(r))} × {r.qty}{" "}
                  {r.percent > 0 && " · " + r.percent + "% off"}{" "}
                  {r.kind === "membership" && "per month"}
                </p>
                {!id && (
                  <div className="bar">
                    {r.kind !== "membership" && (
                      <Form
                        action="quantity"
                        className="bar"
                        fields={{ id: r.id, variant: r.variant }}
                        label="Update"
                      >
                        <input
                          aria-label="Quantity"
                          type="number"
                          name="qty"
                          min="1"
                          max="99"
                          defaultValue={r.qty}
                        />
                      </Form>
                    )}
                    <Form
                      action="remove"
                      fields={{ id: r.id, variant: r.variant }}
                      label="Remove"
                    />
                  </div>
                )}
              </section>
            ))}
            {!id && (
              <Form className="bar" action="coupon" label="Apply">
                <input
                  name="code"
                  placeholder="Discount code"
                  defaultValue={rows[0].code}
                />
              </Form>
            )}
            {offers
              .filter((o) => !rows.some((r) => r.id === o.id))
              .map((o) => (
                <p key={o.id}>
                  You may also like <a href={"/l/" + o.id}>{o.title}</a>
                </p>
              ))}
            <div className="panel pad">
              <h2>Subtotal {money(amount)}</h2>
              {!user && p.kind === "membership" ? (
                <a
                  className="btn"
                  href={"/login?next=/checkout" + (id ? "&product=" + id : "")}
                >
                  Log in to check out
                </a>
              ) : id && p.variants ? (
                <a href={"/l/" + id}>Choose a version</a>
              ) : (
                <Form action={id ? "buy" : "pay"} fields={{ id }}>
                  {!user && (
                    <>
                      <label>
                        Email
                        <input type="email" name="email" required />
                      </label>
                      <p>
                        Guest purchases stay available on this browser for 30
                        days. Sign up here with the same email to keep them.
                      </p>
                      <a href="/login?next=/checkout">Log in instead</a>
                    </>
                  )}
                  <button disabled={!!amount && !demo && !paid}>
                    {!amount
                      ? "Get for free"
                      : demo
                        ? "Simulate payment"
                        : paid
                          ? "Continue to payment"
                          : "Payments unavailable"}
                  </button>
                </Form>
              )}
            </div>
          </>
        )}
      </>
    );
  }
  return (
    <>
      <h1>Library</h1>
      {!user && (
        <p>
          <a href="/signup">Create an account</a> with the same email on this
          device within 30 days to keep your purchases.
        </p>
      )}
      <a href={archived ? "/library" : "/library?archived=1"}>
        {archived ? "All purchases" : "Archived purchases"}
      </a>
      {!rows.length && <p className="my-6">No purchases here yet.</p>}
      {rows.map((r) => (
        <article key={r.receipt} className="panel pad">
          <h2>
            <a href={"/library/purchase/" + r.receipt}>{r.title}</a> {r.variant}
          </h2>
          <div className="whitespace-pre-wrap">
            {r.body.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
              i % 2 ? (
                <a key={i} href={part}>
                  {part}
                </a>
              ) : (
                part
              ),
            )}
          </div>
          {r.filename && (
            <a className="btn" href={"/api/download?id=" + r.id}>
              Download {r.filename}
            </a>
          )}
          <div className="bar">
            <Form
              fields={{ id: r.receipt }}
              action={r.archived ? "unarchive" : "archive"}
              label={r.archived ? "Restore" : "Archive"}
            />
            {!!r.archived && (
              <Form
                fields={{ id: r.receipt }}
                action="delete"
                label="Delete from library"
              />
            )}
            {r.subscription && r.customer && (
              <Form
                action="portal"
                fields={{ id: r.receipt }}
                label="Manage subscription"
              />
            )}
          </div>
        </article>
      ))}
      {messages.map((m, i) => (
        <article key={i} className="panel pad">
          <h2>{m.subject}</h2>
          <p>{m.body}</p>
        </article>
      ))}
    </>
  );
}
