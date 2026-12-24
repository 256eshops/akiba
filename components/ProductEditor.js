import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { kindLabels, storeKey } from "../lib/categories";
import { ugx } from "../lib/market";
import { suggestions } from "../lib/listing-assistant";
import { tiers, languages, split } from "../lib/uganda";
import { useCategories } from "./CategoryContext";
import { Categories, ListingAssistant } from "./ListingTools";
import { Connect, publishProduct, Share, useAction } from "./Uganda";
import { Form } from "./Shared";

function Delivery({ stores, store, setStore, referrals }) {
  const { categoryName } = useCategories();
  const build = store === "build";
  const options = build ? tiers : [["Full access", ""]];
  return (
    <>
      <details className="ak-listing-options">
        <summary>
          Delivery · {categoryName(store)} · Language &amp; voice intro
        </summary>
        <div className="ug-fields">
          <label>
            Delivery store
            <select
              name="store"
              value={store}
              onChange={(e) => setStore(e.target.value)}
            >
              {stores.map((k) => (
                <option value={k} key={k}>
                  {categoryName(k)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select name="language">
              {languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Voice introduction (optional, 60 seconds, 2 MiB)
          <input name="voice" type="file" accept="audio/*" capture="user" />
        </label>
      </details>
      {build && (
        <>
          <label>
            Site license terms
            <input
              name="site"
              maxLength={150}
              required
              defaultValue="Single-site construction license"
            />
          </label>
          <label className="ug-check">
            <input type="checkbox" name="installments" />
            Offer a 30% Premium deposit for the first Basic plan page. Release
            the complete package after the remaining 70%.
          </label>
        </>
      )}
      <small>
        Up to 100 MiB per file.{" "}
        {build
          ? "All public plan previews are blurred."
          : "Up to two PDF pages are public. The last page stays locked."}
        {store === "scholar" && " Suggested range · UGX 5,000–25,000."}
      </small>
      {options.map(([label, desc, price], i) => (
        <fieldset className="ug-stack" key={i}>
          {build && (
            <legend>
              {label} · {desc}
            </legend>
          )}
          <label>
            {store === "scholar" || (build && !i)
              ? "Product file (PDF)"
              : "Product file"}
            <input
              type="file"
              required
              name={"file" + i}
              accept={
                store === "scholar" || (build && !i)
                  ? ".pdf"
                  : build
                    ? i === 1
                      ? ".pdf,.zip"
                      : ".zip"
                    : ".pdf,.zip,image/*,audio/*"
              }
            />
          </label>
          {i > 0 && (
            <label>
              {label} price in UGX
              <input
                name={"price" + i}
                type="number"
                min="1000"
                max="100000000"
                defaultValue={price}
                required
              />
            </label>
          )}
        </fieldset>
      ))}
      <label className="ug-check">
        <input name="referrals" type="checkbox" defaultChecked={referrals} />{" "}
        Allow affiliates to promote this product
      </label>
      <label className="ug-check">
        <input type="checkbox" required />I own the rights to sell these files
        and can provide the listed services.
      </label>
    </>
  );
}

export default function ProductEditor({
  product: p,
  mode,
  stores,
  origin,
  wallet,
}) {
  const categories = useCategories();
  const [matches, setMatches] = useState([]);
  const [path, setPath] = useState(p.category || "");
  const [currency, setCurrency] = useState(p.id && !p.slug ? "USD" : "UGX");
  // Remember each amount separately. Changing currency never converts a price.
  const [prices, setPrices] = useState({
    UGX: p.slug ? String(p.price) : "0",
    USD: p.slug ? "0" : String((p.price || 0) / 100),
  });
  const [kind, setKind] = useState(p.kind || "digital");
  const [selectedStore, setStore] = useState("");
  const [linked, setLinked] = useState(!!wallet);
  const [progress, setProgress] = useState("");
  const [done, setDone] = useState(null);
  const { run, error, busy } = useAction();
  const shillings = currency === "UGX";
  const mobile = shillings && (!!p.slug || Number(prices.UGX) > 0);
  const store =
    selectedStore ||
    (stores.includes(storeKey(path))
      ? storeKey(path)
      : stores.includes("books")
        ? "books"
        : stores[0]);
  const unavailable =
    mode === "disabled" || !stores.length || wallet?.suspended;
  const canPublish = mobile && linked && !unavailable;
  const membership = kind === "membership";
  function publish(e) {
    if (e.nativeEvent.submitter?.name === "saveDraft") {
      const fields = e.currentTarget.elements;
      for (const k of ["title", "price", "cover"])
        if (!fields.namedItem(k).reportValidity()) {
          e.preventDefault();
          break;
        }
      return;
    }
    e.preventDefault();
    if (!linked || unavailable || busy) return;
    const data = new FormData(e.currentTarget);
    run(async () => {
      try {
        const { path } = await publishProduct(data, setProgress);
        setDone({ title: data.get("title"), path });
      } finally {
        setProgress("");
      }
    });
  }
  if (done)
    return (
      <div className="ug-card ug-stack">
        <h2>Your product is live</h2>
        <a href={done.path}>{origin + done.path}</a>
        <Share origin={origin} {...done} />
        <a className="ug-link" href="/earn?view=vendor">
          Track sales and referrals →
        </a>
        <a className="ug-link" href="/create">
          Add another product →
        </a>
      </div>
    );
  return (
    <>
      <h1>{p.id ? "Edit product" : "New product"}</h1>
      {!p.id && (
        <a className="ug-link" href="/events/new">
          Organizing an event? Sell tickets →
        </a>
      )}
      <Form
        className="panel pad ak-editor"
        action="save"
        fields={{ id: p.id, currency }}
        onSubmit={canPublish ? publish : undefined}
      >
        <fieldset className="ak-fields" disabled={busy}>
          <label>
            Name
            <input
              name="title"
              required
              maxLength="150"
              defaultValue={p.title}
              placeholder="e.g. Biology revision notes"
              onBlur={(e) =>
                setMatches(suggestions(e.target.value, "", categories))
              }
            />
          </label>
          <div className="ak-pricing">
            <label>
              {canPublish && store === "build" ? "Basic price" : "Price"}
              {p.id && " in " + currency}
              <input
                required
                name="price"
                type="number"
                inputMode={shillings ? "numeric" : "decimal"}
                min={membership ? "0.01" : mobile ? "1000" : "0"}
                max={shillings ? "100000000" : "999999.99"}
                step={shillings ? "1" : "0.01"}
                value={prices[currency]}
                onChange={(e) =>
                  setPrices({ ...prices, [currency]: e.target.value })
                }
                onFocus={(e) => {
                  if (e.target.value === "0") e.target.select();
                }}
              />
            </label>
            {!p.id && (
              <div role="group" aria-label="Currency" className="ak-currency">
                {["UGX", "USD"].map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={currency === code}
                    disabled={membership && code === "UGX"}
                    onClick={() => setCurrency(code)}
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}
          </div>
          {(!p.id || p.slug) && (
            <small role="status">
              {membership
                ? "Monthly memberships are billed in USD."
                : shillings
                  ? unavailable
                    ? mobile
                      ? "Mobile Money is unavailable. You can save a UGX draft."
                      : "Mobile Money is unavailable. Enter 0 for free access."
                    : p.slug
                      ? "Mobile Money · Minimum UGX 1,000."
                      : "Mobile Money · Minimum UGX 1,000. Enter 0 for free access."
                  : "Stripe · Enter dollars and cents or 0 for free access."}
            </small>
          )}
          {mobile && Number(prices.UGX) >= 1000 && (
            <div className="ak-sale-split">
              <strong>
                You keep {ugx(split(Number(prices.UGX), true).creator)}
              </strong>
              <small>
                On a referred sale, AKIBA pays the affiliate{" "}
                {ugx(split(Number(prices.UGX), true).affiliate)} from its share.
              </small>
            </div>
          )}
          {!path && matches.length > 0 && (
            <div
              className="ak-category-picks"
              aria-label="Suggested categories"
            >
              {matches.map((k) => (
                <button
                  type="button"
                  key={k}
                  title={categories.label(k)}
                  onClick={() => setPath(k)}
                >
                  {categories.categoryName(k)}
                </button>
              ))}
            </div>
          )}
          <Categories value={path} onChange={setPath} required={canPublish} />
          <details className="ak-listing-options" open={!!p.id}>
            <summary>
              {kindLabels[kind]} · Type, cover &amp; description
            </summary>
            <label>
              Product type
              <select
                name="kind"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {Object.entries(kindLabels).map(([value, label]) => (
                  <option
                    key={value}
                    value={value}
                    disabled={shillings && value === "membership"}
                  >
                    {label}
                    {shillings && value === "membership" ? " (USD only)" : ""}
                  </option>
                ))}
              </select>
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
                maxLength={mobile ? 4000 : undefined}
                placeholder="What will buyers get?"
              />
            </label>
            <ListingAssistant onCategory={setPath} />
          </details>
          <fieldset hidden={mobile} disabled={mobile} className="ak-fields">
            <details className="ak-listing-options" open={!!p.variants}>
              <summary>Product versions (optional)</summary>
              <label>
                One version per line
                <textarea name="variants" defaultValue={p.variants} />
              </label>
            </details>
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
            <Button type="submit">Save product</Button>
          </fieldset>
          {mobile && !canPublish && (
            <>
              <small>
                {unavailable
                  ? "You can add the file and publish when Mobile Money is available."
                  : "Link your wallet below to add the file and publish, or save a draft now."}
              </small>
              <Button type="submit">Save draft</Button>
            </>
          )}
          {(!p.id || p.slug) && !unavailable && linked && (
            <fieldset hidden={!mobile} disabled={!mobile} className="ak-fields">
              <Delivery
                {...{ stores, store, setStore }}
                referrals={p.referrals ?? true}
              />
              <Button type="submit" disabled={busy}>
                Publish and get share link
              </Button>
              <button
                type="submit"
                className="ug-link"
                disabled={busy}
                name="saveDraft"
                value="1"
                formNoValidate
              >
                Save draft without files
              </button>
            </fieldset>
          )}
        </fieldset>
        {mobile && error}
        {progress && <span role="status">{progress}</span>}
      </Form>
      {mobile && !unavailable && !linked && (
        <Connect mode={mode} onLinked={() => setLinked(true)} />
      )}
    </>
  );
}
