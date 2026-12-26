import Head from "next/head";
import { Header, Footer } from "../../components/Marketplace";
import VendorForm from "../../components/VendorForm";
import { member } from "../../lib/db";
import { can } from "../../lib/permissions";
import { vendorReview } from "../../lib/vendors";
import { eventTime } from "../../lib/event-format";
export async function getServerSideProps({ req, res, query }) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  const user = await member(req);
  if (!can(user, "vendors")) return { notFound: true };
  const page = Math.min(100000, Math.max(0, parseInt(query.page, 10) || 0));
  const data = await vendorReview(user, String(query.member || ""), page);
  return data ? { props: { user, page, ...data } } : { notFound: true };
}

function Decision({ item }) {
  const pending = item.state === "pending";
  return (
    <VendorForm id={item.id}>
      {pending && (
        <>
          <p>
            Check government ID and authority to act for any business through a
            secure channel. Verify the beneficiary and any Mobile Money number
            against the provider record. Store only a private case reference
            here.
          </p>
          <label>
            Verification case reference
            <input name="reference" maxLength={100} />
          </label>
          <label className="ak-consent">
            <input type="checkbox" name="identity" value="yes" />
            Identity, contact and business details verified
          </label>
          <label className="ak-consent">
            <input type="checkbox" name="payout" value="yes" />
            Payout ownership verified
          </label>
        </>
      )}
      <label>
        {pending ? "Decision note" : "Reason for suspension"}
        <textarea name="note" required maxLength={500} />
      </label>
      <small>
        Explain any rejection or suspension to the applicant. Do not include
        confidential details.
      </small>
      {pending ? (
        <div className="ug-row">
          <button className="ak-cta" value="approve">
            Approve vendor
          </button>
          <button value="reject">Reject application</button>
        </div>
      ) : (
        <>
          <label className="ak-consent">
            <input type="checkbox" required />
            Hide all products, pause published events and block new vendor
            payouts. Existing purchases remain on record.
          </label>
          <button value="suspend">Suspend vendor</button>
        </>
      )}
    </VendorForm>
  );
}
export default function Vendors({
  user,
  queue,
  page,
  seller,
  applications,
  reports,
  decisions,
}) {
  return (
    <div className="akiba">
      <Head>
        <title>Vendor review | AKIBA</title>
      </Head>
      <Header user={user} />
      <main className="ak-wrap ug-page ug-stack ak-support">
        <a href="/account">My account</a>
        <h1>Vendor applications</h1>
        {queue ? (
          <>
            {!queue.length && <p>No applications here.</p>}
            {queue.slice(0, 30).map((v) => (
              <a
                key={v.id}
                className="ug-card ug-stack"
                href={"/admin/vendors?member=" + v.member}
              >
                <b>
                  {v.legal_name} · {v.state}
                </b>
                {v.email} · {eventTime(v.submitted)} EAT
              </a>
            ))}
            <div className="ug-row">
              {page > 0 && <a href={"?page=" + (page - 1)}>Previous</a>}
              {queue.length > 30 && <a href={"?page=" + (page + 1)}>Next</a>}
            </div>
          </>
        ) : (
          <>
            <a href="/admin/vendors">All applications</a>
            <h2>{seller.email}</h2>
            <small>Member {seller.id}</small>
            {reports.map((r) => (
              <article className="ug-card ug-stack" key={r.ticket}>
                <b>
                  Reported {r.kind} · {r.title}
                </b>
                <p>{r.message}</p>
                {r.order_ref && <p>Linked order · {r.order_ref}</p>}
                {r.publisher && <p>Publisher or file editor · {r.publisher}</p>}
                <small>
                  {r.listing} · {eventTime(r.created)} EAT
                </small>
                {can(user, "support") && (
                  <a href={"/support?queue=1#request-" + r.ticket}>
                    {r.answered ? "Answered" : "Open report"}
                  </a>
                )}
              </article>
            ))}
            {!applications.length && <p>No vendor application on record.</p>}
            {applications.map((v) => (
              <article key={v.id} className="ug-card ug-stack">
                <h2>
                  {v.legal_name} · {v.state}
                </h2>
                <small>
                  {v.email} · {eventTime(v.submitted)} EAT
                </small>
                <p>
                  {v.business
                    ? v.business + " · " + v.registration
                    : "Individual"}
                </p>
                <p>
                  {v.phone} · {v.city}, {v.country}
                </p>
                <p>{v.goods}</p>
                <b>Beneficiary · {v.beneficiary}</b>
                <p>{v.wallet_phone || "No Mobile Money requested"}</p>
                {v.evidence && <p>Verification case · {v.evidence}</p>}
                {v.member !== user.id &&
                  ["pending", "approved"].includes(v.state) && (
                    <Decision item={v} />
                  )}
              </article>
            ))}
            <h2>Decision history</h2>
            {decisions.map((d, i) => (
              <article key={i}>
                <b>
                  {d.action} · {d.email}
                </b>
                <p>
                  {eventTime(d.created)} EAT · {d.reason}
                </p>
              </article>
            ))}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
