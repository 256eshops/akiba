import Head from "next/head";
import { useState } from "react";
import { Header } from "../../components/Marketplace";
import { member } from "../../lib/db";
import { canReview } from "../../lib/review";
import {
  methods,
  packageSettings,
  promotionsReady,
} from "../../lib/promotions";

export async function getServerSideProps({ req, res }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  if (!user)
    return {
      redirect: {
        destination: "/login?next=%2Fadmin%2Fpackages",
        permanent: false,
      },
    };
  if (!canReview(user)) return { notFound: true };
  const packages = await packageSettings(user);
  const enabled =
    Object.values(methods()).some(Boolean) && (await promotionsReady());
  return { props: { user, packages, enabled } };
}

function PackageForm({ initial }) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [published, setPublished] = useState(saved.published);
  const period = saved.plan[0].toUpperCase() + saved.plan.slice(1);

  async function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/v1/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: saved.plan,
          version: saved.version,
          name: data.get("name"),
          description: data.get("description"),
          amount: data.get("amount") ? Number(data.get("amount")) : null,
          published,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "Unable to save this package.");
      setSaved(result);
      setMessage(
        published
          ? "Saved and visible to vendors."
          : "Saved and hidden from vendors.",
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="ca-box"
      onSubmit={save}
      aria-label={period}
      onChange={() => {
        setMessage("");
        setError("");
      }}
    >
      <div className="ak-package-heading">
        <h2>{period}</h2>
        <small>
          {saved.published ? "Published" : saved.version ? "Hidden" : "Not set"}
        </small>
      </div>
      <label>
        Package name
        <input
          required
          name="name"
          maxLength={60}
          defaultValue={saved.name}
          disabled={busy}
        />
      </label>
      <label>
        Price per product (UGX)
        <input
          name="amount"
          type="number"
          inputMode="numeric"
          min={1000}
          max={100000000}
          step={1}
          required={published}
          defaultValue={saved.amount ?? ""}
          disabled={busy}
        />
      </label>
      <label>
        Short description (optional)
        <textarea
          rows={3}
          maxLength={160}
          name="description"
          defaultValue={saved.description}
          disabled={busy}
        />
      </label>
      <div className="ca-checks">
        <label>
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            disabled={busy}
          />{" "}
          Show to vendors
        </label>
      </div>
      <button type="submit" className="ak-cta" disabled={busy}>
        {busy ? "Saving…" : "Save " + saved.plan + " package"}
      </button>
      {error && (
        <p className="ca-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export default function AdminPackages({ user, packages, enabled }) {
  return (
    <div className="akiba">
      <Head>
        <title>Manage packages | AKIBA</title>
      </Head>
      <Header user={user} reviewer view="review" />
      <main className="ak-wrap ca-page ca-stack">
        <div className="ca-checks">
          <a href="/review">Marketplace review</a>
          <a href="/sell">View seller page →</a>
        </div>
        <h1>Premium packages</h1>
        <p>
          Each package promotes one product on Home and Explore. Standard
          listings stay free and sales commissions still apply.
        </p>
        <p>
          Clear “Show to vendors” and save to pause new purchases. Existing
          checkouts and renewals keep their original price.
        </p>
        {!enabled && (
          <p role="status">
            Billing is offline. Vendors can view published packages, but
            checkout is unavailable.
          </p>
        )}
        <div className="ak-packages">
          {packages.map((item) => (
            <PackageForm key={item.plan} initial={item} />
          ))}
        </div>
      </main>
    </div>
  );
}
