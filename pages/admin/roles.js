import Head from "next/head";
import { useState } from "react";
import { Header, Footer } from "../../components/Marketplace";
import { useAction } from "../../components/Uganda";
import { member } from "../../lib/db";
import { can, roleNames, staffRoles } from "../../lib/permissions";
import { rolePage } from "../../lib/staff";
import { eventTime } from "../../lib/event-format";

export async function getServerSideProps({ req, res, query }) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  const user = await member(req);
  if (!user)
    return {
      redirect: {
        destination: "/login?next=%2Fadmin%2Froles",
        permanent: false,
      },
    };
  if (!can(user, "roles")) return { notFound: true };
  const page = Math.min(100000, Math.max(0, parseInt(query.page, 10) || 0));
  const data = await rolePage(user, String(query.member || ""), page);
  if (!data) return { notFound: true };
  return { props: { user, ...data } };
}

const link = (id) => "/admin/roles?member=" + encodeURIComponent(id);
async function send(body) {
  const res = await fetch("/api/v1/staff", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Could not update access.");
  return data;
}

function Search() {
  const { busy, error, run } = useAction();
  function submit(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    run(async () =>
      location.assign(link((await send({ action: "find", email })).id)),
    );
  }
  return (
    <form className="ug-card ug-stack" onSubmit={submit}>
      <label>
        Find a registered user
        <input
          type="email"
          name="email"
          placeholder="Exact sign-in email"
          autoComplete="off"
          maxLength={254}
          required
        />
      </label>
      <button className="ak-cta" disabled={busy}>
        Find user
      </button>
      {error}
    </form>
  );
}

function Edit({ person }) {
  const [roles, setRoles] = useState(person.staff);
  const { busy, error, run } = useAction();
  const changed = roleNames(roles) !== roleNames(person.staff);
  function toggle(key, checked) {
    setRoles((current) =>
      checked
        ? key === "admin"
          ? ["admin"]
          : [...current.filter((k) => k !== "admin"), key]
        : current.filter((k) => k !== key),
    );
  }
  function save(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    run(async () => {
      const saved = await send({
        action: "set",
        id: person.id,
        email: person.email,
        version: person.version,
        roles,
        reason,
      });
      location.replace(link(person.id) + "&version=" + saved.version + "#changes");
    });
  }
  return (
    <form onSubmit={save} className="ug-card ug-stack">
      <h2>{person.email}</h2>
      <p>Current access · {roleNames(person.staff)}</p>
      <small>
        {person.vendor ? "Approved vendor" : "Customer"} · Staff roles do not
        change vendor approval.
      </small>
      <fieldset className="ak-vendor-fields ug-stack" disabled={busy}>
        <legend>Choose staff roles</legend>
        {staffRoles.map(([key, title, text]) => (
          <label className="ak-consent" key={key}>
            <input
              type="checkbox"
              name={key}
              checked={roles.includes(key)}
              onChange={(e) => toggle(key, e.target.checked)}
            />
            <span>
              <b>{title}</b>
              <br />
              <small>{text}</small>
            </span>
          </label>
        ))}
        {roles.length > 0 && (
          <button
            type="button"
            className="ug-link"
            onClick={() => setRoles([])}
          >
            Clear staff roles
          </button>
        )}
        {changed && (
          <>
            <div className="ug-note">New access · {roleNames(roles)}</div>
            <label>
              Reason for change
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={300}
                rows={2}
              />
            </label>
            <label className="ak-consent" key={roleNames(roles)}>
              <input type="checkbox" required />
              <span>Confirm these changes for {person.email}</span>
            </label>
          </>
        )}
        {error}
        <button disabled={!changed} className="ak-cta">
          {busy
            ? "Saving…"
            : roles.length
              ? "Save roles"
              : "Remove staff access"}
        </button>
      </fieldset>
    </form>
  );
}
export default function Roles({ user, people, selected, history, page, more }) {
  return (
    <div className="akiba">
      <Head>
        <title>Manage user roles | AKIBA</title>
      </Head>
      <Header user={user} />
      <main className="ak-wrap ug-page ug-stack ak-support">
        <a href="/account">← My account</a>
        <span className="ak-kicker">Superadmin</span>
        <h1>Manage user roles</h1>
        {selected ? (
          <>
            <a href="/admin/roles">All users</a>
            {selected.id === user.id ? (
              <p className="ug-note">
                You are the superadmin. Your access is protected.
              </p>
            ) : (
              <Edit key={selected.id} person={selected} />
            )}
          </>
        ) : (
          <>
            <p>
              Give each person only the tools they need. To approve a seller,
              use <a href="/admin/vendors">Vendor applications</a>.
            </p>
            <Search />
            <section className="ug-card ug-stack">
              <h2>Registered users</h2>
              {people.map((p) => (
                <a href={link(p.id)} className="ak-role-row" key={p.id}>
                  <b>{p.email}</b>
                  <small>
                    {p.vendor ? "Approved vendor" : "Customer"} ·{" "}
                    {roleNames(p.staff)}
                  </small>
                </a>
              ))}
              <div className="ug-row">
                {page > 0 && <a href={"?page=" + (page - 1)}>Previous</a>}
                {more && <a href={"?page=" + (page + 1)}>Next</a>}
              </div>
            </section>
          </>
        )}
        <section className="ug-card ug-stack" id="changes">
          <h2>Recent role changes</h2>
          {!history.length && <p>No changes recorded.</p>}
          {history.map((h) => (
            <article key={h.id} className="ak-role-row">
              <strong>{h.target}</strong>
              <p>
                {roleNames(h.before_roles.split(","))} →{" "}
                {roleNames(h.after_roles.split(","))}
              </p>
              <p>{h.reason}</p>
              <small>
                {h.actor || "Initial setup"} · {eventTime(h.created)} EAT
              </small>
            </article>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}
