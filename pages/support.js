import Admin from "../components/admin/Layout";
import Workspace from "../components/Workspace";
import { useAction } from "../components/Uganda";
import { member } from "../lib/db";
import { can } from "../lib/permissions";
import { requestsFor } from "../lib/support";
import { eventTime } from "../lib/event-format";
import Head from "next/head";

export async function getServerSideProps({ req, res, query }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  const report =
    typeof query.report === "string" &&
    /^(event|product)-[a-f0-9-]{36}$/.test(query.report)
      ? query.report
      : "";
  if (!user)
    return {
      redirect: {
        destination: report
          ? "/login?next=" + encodeURIComponent("/support?report=" + report)
          : query.queue === "1"
            ? "/login?next=%2Fsupport%3Fqueue%3D1"
            : query.view === "vendor"
              ? "/login?next=%2Fsupport%3Fview%3Dvendor"
              : "/login?next=/support",
        permanent: false,
      },
    };
  const queue = query.queue === "1",
    reviewer = can(user, "support");
  if (queue && !reviewer) return { notFound: true };
  return {
    props: {
      user,
      vendor:
        user.roles.includes("vendor") &&
        (query.view === "vendor" || query.topic === "Premium"),
      queue,
      report,
      premium: query.topic === "Premium",
      sent: typeof query.sent === "string" ? query.sent : "",
      rows: await requestsFor(user, queue),
    },
  };
}

function RequestForm({ id, premium, report, vendor }) {
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const r = await fetch("/api/v1/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          report,
          action: id ? "reply" : "create",
          id,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Could not save the request.");
      if (id) location.reload();
      else
        location.assign(
          "/support?" +
            (vendor ? "view=vendor&" : "") +
            "sent=" +
            data.id +
            "#request-" +
            data.id,
        );
    });
  }
  return (
    <form className="ug-card ug-stack" onSubmit={submit}>
      {id ? (
        <label>
          Reply to customer
          <textarea name="reply" required rows={4} maxLength={3000} />
        </label>
      ) : (
        <>
          <h2>{report ? "Report a listing" : "New support request"}</h2>
          {report && (
            <p>
              The listing reference and vendor will be linked automatically.
              Describe the issue without attaching explicit material.
            </p>
          )}
          {report && (
            <label>
              Order or booking reference (optional)
              <input name="order" maxLength={100} />
              <small>Use a reference from a purchase on this account.</small>
            </label>
          )}
          <label>
            Topic
            <select
              name="topic"
              defaultValue={
                report?.startsWith("event-")
                  ? "Events"
                  : premium
                    ? "Premium"
                    : "Products"
              }
            >
              {[
                "Products",
                "Events",
                "Payments",
                "Premium",
                "Account",
                "Other",
              ].map((topic) => (
                <option key={topic}>{topic}</option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <input
              name="subject"
              required
              maxLength={120}
              defaultValue={
                report
                  ? "Report " + report
                  : premium
                    ? "Premium promotion enquiry"
                    : ""
              }
            />
          </label>
          <label>
            How can we help?
            <textarea name="message" required rows={4} maxLength={3000} />
          </label>
          <small>
            Include the product, event or order reference. Keep passwords, PINs
            and verification codes private.
          </small>
        </>
      )}
      {error}
      <button type="submit" className="ak-cta" disabled={busy}>
        {busy ? "Saving…" : id ? "Reply and close" : "Submit request"}
      </button>
    </form>
  );
}
export default function Support({
  report,
  user,
  vendor,
  queue,
  rows,
  premium,
  sent,
}) {
  const content = (
    <div className="ug-stack ak-support">
      {!queue && <h1>{vendor ? "Vendor support" : "Customer support"}</h1>}
      {!queue && (
        <>
          <p>
            Signed in as {user.email}. Check this page for replies from AKIBA.
          </p>
          <RequestForm vendor={vendor} premium={premium} report={report} />
          <h2>My requests</h2>
        </>
      )}
      {!rows.length && (
        <p>
          {queue
            ? "No requests awaiting a reply."
            : "You have no support requests yet."}
        </p>
      )}
      {rows.map((row) => (
        <article
          className="ug-card ug-stack"
          key={row.id}
          id={"request-" + row.id}
        >
          {sent === row.id && (
            <p role="status" className="ug-note">
              Request submitted. Check here for a reply.
            </p>
          )}
          <div className="ug-row">
            <strong>
              {row.topic} · {row.answered ? "Answered" : "Open"}
            </strong>
            <small>{eventTime(row.created)} EAT</small>
          </div>
          <h3>{row.subject}</h3>
          <small>
            #{row.id.slice(0, 8)} {queue && row.email}
          </small>
          <p>{row.message}</p>
          {queue && row.vendor && (
            <section className="ug-note ug-stack">
              {can(user, "vendors") && (
                <a href={"/admin/" + row.kind + "s/" + row.listing}>
                  Review listing
                </a>
              )}
              <b>
                Reported {row.kind} · {row.title}
              </b>
              <small>
                Listing {row.listing} · Publisher or file editor{" "}
                {row.publisher || "No history recorded"}
              </small>
              {row.order_ref && <b>Linked order · {row.order_ref}</b>}
              {can(user, "vendors") ? (
                <a href={"/admin/vendors?member=" + row.vendor}>
                  Review vendor · {row.vendor_email}
                </a>
              ) : (
                <small>Vendor reference · {row.vendor}</small>
              )}
            </section>
          )}
          {row.reply && (
            <div className="ug-note">
              <b>AKIBA support · {eventTime(row.answered)} EAT</b>
              <p>{row.reply}</p>
            </div>
          )}
          {queue && <RequestForm id={row.id} />}
        </article>
      ))}
    </div>
  );
  if (queue)
    return (
      <Admin user={user} section="support">
        {content}
      </Admin>
    );
  return (
    <Workspace
      area={vendor ? "Vendor" : "Customer"}
      user={user}
      active="support"
    >
      <Head>
        <title>Support | AKIBA</title>
      </Head>

      <main className="ak-wrap ug-page ak-support">{content}</main>
    </Workspace>
  );
}
