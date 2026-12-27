import { Print } from "../components/PageIntro";
import Workspace from "../components/Workspace";
import { useState } from "react";
import { ArrowRight, Search, Wallet } from "lucide-react";
import { Header, Footer } from "../components/Marketplace";
import { Connect, Mode, Share } from "../components/Uganda";
import ShareHead from "../components/ShareHead";
import { member } from "../lib/db";
import { walletFor } from "../lib/vault";
import { affiliateCatalog, performance } from "../lib/referrals";
import { shareOrigin } from "../lib/app-origin.mjs";
import { paymentMode } from "../lib/ak-config";
import { databaseConfigured } from "../lib/database-config.mjs";
import { sharePath, split } from "../lib/uganda";
import { ugx } from "../lib/market";

export async function getServerSideProps({ req, res, query }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  const wallet = await walletFor(user);
  const view = ["vendor", "affiliate"].includes(query.view)
    ? query.view
    : "browse";
  if (user && view === "vendor" && !user.canSell)
    return { redirect: { destination: "/account?apply=1", permanent: false } };
  const search = String(query.q || "")
    .trim()
    .slice(0, 90);
  const page = Math.max(0, Math.min(10000, parseInt(query.page, 10) || 0));
  const mode = paymentMode();
  const props = {
    user,
    wallet,
    view,
    mode,
    origin: shareOrigin(req.headers) || "",
    search,
    page,
    payouts: mode !== "live" || process.env.AKIBA_LIVE_PAYOUTS === "1",
  };
  if (view === "browse")
    Object.assign(
      props,
      databaseConfigured()
        ? await affiliateCatalog(user, search, page)
        : { rows: [], more: false },
    );
  else if (user) props.stats = await performance(user, view === "vendor");
  return { props };
}

function ReferralSwitch({ product }) {
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(!!product.active);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="ug-link"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const r = await fetch("/api/v1/referrals", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ product: product.id, active: !active }),
            });
            const data = await r.json();
            if (!r.ok) throw Error(data.error || "Could not change referrals.");
            setActive(data.active);
          } catch (err) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving…" : active ? "Pause referrals" : "Enable referrals"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Report({ stats: { total, products, tracked, recent }, vendor }) {
  const cards = [
    ["Sales", total.sales],
    ...(vendor ? [["Referred sales", total.referred]] : []),
    ...(tracked ? [["Link visits", total.visits]] : []),
    ["Product revenue", ugx(total.gross)],
    [vendor ? "Your earnings" : "Commission earned", ugx(total.earnings)],
    ["Sent to wallet", ugx(total.paid)],
    ["Awaiting payout", ugx(total.pending)],
    ["On hold", ugx(total.held)],
    ...(total.blocked ? [["Disputed or revoked", ugx(total.blocked)]] : []),
    ...(total.failed ? [["Failed transfers", ugx(total.failed)]] : []),
  ];
  return (
    <>
      <div className="ug-row">
        <h2>{vendor ? "Vendor performance" : "My referral earnings"}</h2>
        <a className="ug-link" href="/wallet">
          <Wallet size={18} /> Wallet &amp; transfers
        </a>
      </div>
      <div className="ak-earn-metrics">
        {cards.map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <small>
        All-time Mobile Money sales. Earnings exclude disputed and revoked
        payments. Sent amounts include earlier transfers.{" "}
        {tracked && "Each browser counts once per referral link."}
      </small>
      <div className="ug-row">
        <h2>By product</h2>
        <a className="ug-link" href={vendor ? "/create" : "/earn"}>
          {vendor ? "List a product" : "Find products"} <ArrowRight size={16} />
        </a>
      </div>
      {vendor && (
        <p>
          On a referred sale you keep 80%. AKIBA pays the promoter from its
          share. Pausing stops new referrals and leaves existing orders intact.
        </p>
      )}
      {!products.length && (
        <p>
          {vendor
            ? "Your published UGX products will appear here."
            : "Share a referral link to start tracking activity."}
        </p>
      )}
      {products.map((p) => (
        <section className="ug-card ug-stack" key={p.id}>
          <div className="ug-row">
            <h3>{p.title}</h3>
            <strong>{ugx(p.earnings)} earned</strong>
          </div>
          <p>
            {tracked &&
              p.visits +
                (p.visits === 1 ? " link visit · " : " link visits · ")}
            {p.sales} {p.sales === 1 ? "sale" : "sales"} ·{" "}
            {vendor && p.referred + " referred · "}
            {ugx(p.paid)} sent
          </p>
          {vendor && p.published === 1 && <ReferralSwitch product={p} />}
          {vendor && p.published === 0 && <small>Unpublished</small>}
        </section>
      ))}
      <h2>Latest payments</h2>
      {!recent.length && <p>Confirmed purchases will appear here.</p>}
      {recent.map((r, i) => (
        <article key={i} className="ak-earn-payment">
          <div>
            <strong>{r.title}</strong>
            <small>
              {new Date(Number(r.paid)).toLocaleString("en-GB", {
                timeZone: "Africa/Kampala",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              · {r.stage}
              {vendor && (r.promoter ? " · @" + r.promoter : " · Direct")}
            </small>
          </div>
          <div>
            <strong>{ugx(r.earnings)}</strong>
            <small>
              {r.status}
              {r.state !== "confirmed" && " · " + r.state}
            </small>
          </div>
        </article>
      ))}
    </>
  );
}
function Catalog({ rows, search, page, more, wallet, origin, mode }) {
  const link = (n) => "/earn?q=" + encodeURIComponent(search) + "&page=" + n;
  const share = wallet && !wallet.suspended && mode !== "disabled";
  return (
    <>
      <form className="ak-earn-search">
        <input
          type="search"
          aria-label="Search products"
          placeholder="Search products or sellers"
          name="q"
          defaultValue={search}
          maxLength={90}
        />
        <button className="ak-cta" aria-label="Search">
          <Search size={19} />
        </button>
      </form>
      {!rows.length && (
        <p>
          {search
            ? "No matching offers. Try a different search."
            : "No eligible products from other vendors yet."}
        </p>
      )}
      <div className="ak-packages">
        {rows.map((p) => {
          const path = sharePath(p.handle, p.slug, p.id);
          const commission = (n) => ugx(split(n, true).affiliate);
          return (
            <article key={p.id} className="ug-card ug-stack">
              <small>
                {p.category} · {p.language}
              </small>
              <h3>
                <a href={path}>{p.title}</a>
              </h3>
              <span>
                By {p.display_name} · {p.highest > p.price ? "From " : ""}
                {ugx(p.price)}
              </span>
              <strong className="ak-earn-amount">
                Earn {commission(p.price)}
                {p.highest > p.price ? " – " + commission(p.highest) : ""} per
                full sale
              </strong>
              {share && (
                <Share
                  origin={origin}
                  path={path + "?ref=" + wallet.handle}
                  title={
                    p.title +
                    " · I earn a commission if you buy through this link."
                  }
                />
              )}
              <a href={path} className="ug-link">
                View product <ArrowRight size={16} />
              </a>
            </article>
          );
        })}
      </div>
      <div className="ug-row">
        {page > 0 && <a href={link(page - 1)}>← Previous</a>}
        {more && <a href={link(page + 1)}>Next →</a>}
      </div>
    </>
  );
}
export default function Earn(props) {
  const { user, wallet, mode, view, origin, stats, payouts } = props;
  const next = encodeURIComponent(
    view === "browse" ? "/earn" : "/earn?view=" + view,
  );
  const head = (
    <ShareHead
      path="/earn"
      title="Earn with AKIBA"
      origin={origin}
      description="Find products to recommend and earn 10% on eligible Mobile Money sales."
    />
  );
  const content = (
    <main className="ak-wrap ak-selling ug-stack ak-earn">
      <h1>{view === "vendor" ? "UGX earnings" : "Earn with AKIBA"}</h1>
      {view !== "vendor" && (
        <nav className="ak-earn-tabs" aria-label="Affiliate network">
          {[
            ["browse", "Find products"],
            ["affiliate", "My referrals"],
          ].map(([key, text]) => (
            <a
              key={key}
              href={key === "browse" ? "/earn" : "/earn?view=" + key}
              aria-current={key === view ? "page" : undefined}
            >
              {text}
            </a>
          ))}
        </nav>
      )}
      {view === "browse" && (
        <section className="ug-card ug-stack ak-earn-intro">
          <div>
            <Print art="wallet" />
            <h2>Earn 10% on eligible sales</h2>
            <p>
              Pick a product, then share your personal link on WhatsApp or copy
              it. AKIBA sends your commission directly to your linked Mobile
              Money wallet after each confirmed payment.
            </p>
            <small>
              Free to join. Your own products and purchases don’t qualify.
              Instalments earn commission as buyers pay.
            </small>
          </div>
        </section>
      )}
      <Mode mode={mode} />
      {!payouts && (
        <p role="status">
          Live payouts are paused. Commissions stay in the queue until transfers
          resume.
        </p>
      )}
      {!user ? (
        <div className="ug-row">
          <a className="ak-cta" href={"/signup?next=" + next}>
            Join free <ArrowRight size={16} />
          </a>
          <a className="ug-link" href={"/login?next=" + next}>
            Log in
          </a>
        </div>
      ) : wallet?.suspended ? (
        <p>Wallet suspended. Sharing and payouts are paused.</p>
      ) : (
        !wallet && mode !== "disabled" && <Connect mode={mode} affiliate />
      )}
      {view === "browse" ? (
        <Catalog {...props} />
      ) : (
        stats && <Report stats={stats} vendor={view === "vendor"} />
      )}
    </main>
  );
  if (user)
    return (
      <Workspace
        area={view === "vendor" ? "Vendor" : "Customer"}
        active={view === "vendor" ? "earnings" : "affiliate"}
        user={user}
      >
        {head}
        {content}
      </Workspace>
    );
  return (
    <div className="akiba">
      {head}
      <Header user={user} view="earn" />
      {content}
      <Footer />
    </div>
  );
}
