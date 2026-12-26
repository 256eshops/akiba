import Head from "next/head";
import { useState } from "react";
import { Header, Footer } from "../components/Marketplace";
import VendorForm from "../components/VendorForm";
import { member, query } from "../lib/db";
import { canReview } from "../lib/review";
import { masked } from "../lib/uganda";

export async function getServerSideProps({ req, res, query: q }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  const apply = q.apply === "1";
  if (!user)
    return {
      redirect: {
        destination:
          "/login?next=" +
          encodeURIComponent(apply ? "/account?apply=1" : "/account"),
        permanent: false,
      },
    };
  const [application] = await query(
    "SELECT state,note,submitted,wallet_phone FROM ak_vendor_applications WHERE member=$1 ORDER BY submitted DESC LIMIT 1",
    user.id,
  );
  const [customer] = await query(
    "SELECT full_name FROM ak_customers WHERE member=$1",
    user.id,
  );
  const [wallet] = await query(
    "SELECT phone FROM ak_wallets WHERE member=$1",
    user.id,
  );
  return {
    props: {
      user,
      apply,
      reviewer: canReview(user),
      application: application || null,
      name: customer?.full_name || "",
      phone: wallet?.phone || "",
    },
  };
}

function Application({ name, phone }) {
  const [company, setCompany] = useState(false);
  return (
    <VendorForm>
      <h2>Apply to become a vendor</h2>
      <p>
        AKIBA reviewers use these private details to check your identity,
        resolve complaints and verify who should be paid. They may contact you
        at your verified email. Never submit ID scans, PINs or passwords here.
      </p>
      <label>
        Applicant type
        <select
          name="kind"
          onChange={(e) => setCompany(e.target.value === "business")}
        >
          <option value="individual">Individual</option>
          <option value="business">Registered business</option>
        </select>
      </label>
      <label>
        {company ? "Authorised representative’s legal name" : "Full legal name"}
        <input
          name="name"
          defaultValue={name}
          autoComplete="name"
          required
          maxLength={120}
        />
      </label>
      {company && (
        <>
          <label>
            Registered business name
            <input name="business" required maxLength={120} />
          </label>
          <label>
            Business registration number
            <input name="registration" required maxLength={120} />
          </label>
        </>
      )}
      <label>
        Country
        <input
          name="country"
          autoComplete="country-name"
          defaultValue="Uganda"
          required
          maxLength={80}
        />
      </label>
      <label>
        City or district
        <input
          name="city"
          autoComplete="address-level2"
          required
          maxLength={80}
        />
      </label>
      <label>
        Phone with country code
        <input
          name="phone"
          type="tel"
          placeholder="+256…"
          autoComplete="tel"
          required
          maxLength={30}
        />
      </label>
      <label>
        What products or events will you offer?
        <textarea required name="goods" rows={3} maxLength={300} />
      </label>
      <label>
        Legal name on the payout account
        <input required name="beneficiary" maxLength={120} />
      </label>
      <label>
        Mobile Money number for UGX payouts
        <input
          type="tel"
          name="wallet"
          readOnly={!!phone}
          defaultValue={phone}
          placeholder="+256…"
        />
      </label>
      <small>
        Required for Mobile Money sales. Use a number registered to the
        beneficiary. You must also verify it by SMS when linking the wallet. For
        USD payouts, complete Stripe onboarding.
      </small>
      <label className="ak-consent">
        <input type="checkbox" required value="yes" name="accept" />
        <span>
          I confirm these details are accurate and agree to identity and payout
          checks. I will not publish pornography, unlawful material or content I
          have no right to sell. I agree to the{" "}
          <a href="/prohibited">content rules</a> and <a href="/terms">terms</a>
          .
        </span>
      </label>
      <button value="apply" className="ak-cta">
        Submit for review
      </button>
    </VendorForm>
  );
}
export default function Account({
  user,
  reviewer,
  application,
  apply,
  name,
  phone,
}) {
  const state = application?.state;
  return (
    <div className="akiba">
      <Head>
        <title>My account | AKIBA</title>
      </Head>
      <Header user={user} reviewer={reviewer} />
      <main className="ak-wrap ug-page ug-stack ak-support">
        <span className="ak-kicker">Customer account</span>
        <h1>{name || "My account"}</h1>
        <p>Verified email · {user.email}</p>
        <section className="ug-card ug-stack">
          <h2>My purchases</h2>
          <div className="ug-row">
            <a className="ug-link" href="/vault">
              My vault
            </a>
            <a className="ug-link" href="/library">
              USD orders
            </a>
            <a className="ug-link" href="/events/tickets">
              My tickets
            </a>
            <a className="ug-link" href="/support">
              Get support
            </a>
          </div>
        </section>
        {reviewer && (
          <section className="ug-card ug-stack">
            <h2>Reviewer tools</h2>
            <div className="ug-row">
              <a href="/admin/vendors">Vendor applications</a>
              <a href="/support?queue=1">Support inbox</a>
              <a href="/review">Payment reviews</a>
            </div>
          </section>
        )}
        <section className="ug-card ug-stack">
          <span className="ak-kicker">
            Vendor access{state ? " · " + state : ""}
          </span>
          {state && state !== "approved" && application.note && (
            <p className="ug-note">{application.note}</p>
          )}
          {user.vendor ? (
            <>
              <h2>Approved vendor</h2>
              <a href="/dashboard" className="ak-cta">
                Vendor dashboard
              </a>
              <p>
                {application.wallet_phone
                  ? "Reviewed Mobile Money number · " +
                    masked(application.wallet_phone)
                  : "No Mobile Money number reviewed."}{" "}
                {phone && phone === application.wallet_phone
                  ? "Wallet linked."
                  : "To receive UGX payments, link the reviewed number. Contact support for a change."}
              </p>
              <div className="ug-row">
                <a href="/wallet">Mobile Money wallet</a>
                <a href="/payouts">Stripe payouts</a>
              </div>
            </>
          ) : state === "pending" ? (
            <p>
              Application received. A reviewer must check your identity and
              payout details before you can publish. Check here for the
              decision.
            </p>
          ) : state === "suspended" ? (
            <p>
              Publishing and vendor payouts are paused.{" "}
              <a href="/support">Contact support to appeal</a>.
            </p>
          ) : apply ? (
            <Application name={name} phone={phone} />
          ) : (
            <>
              <h2>Start selling</h2>
              <p>
                Request approval to publish products and events, monitor sales
                and receive payouts.
              </p>
              <a className="ak-cta" href="/account?apply=1">
                {state === "rejected"
                  ? "Apply again"
                  : "Apply to become a vendor"}
              </a>
            </>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
