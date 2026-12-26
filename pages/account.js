import { ArrowRight, ShoppingBag, Store } from "lucide-react";
import Head from "next/head";
import { useState } from "react";
import { Header, Footer } from "../components/Marketplace";
import VendorForm from "../components/VendorForm";
import { member, query } from "../lib/db";
import StaffLinks from "../components/StaffLinks";
import { roleNames } from "../lib/permissions";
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
      <h2>Verify your seller details</h2>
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
        <input
          required
          name="beneficiary"
          defaultValue={company ? "" : name}
          key={String(company)}
          maxLength={120}
        />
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
export default function Account({ user, application, apply, name, phone }) {
  const state = application?.state;
  return (
    <div className="akiba">
      <Head>
        <title>My account | AKIBA</title>
      </Head>
      <Header user={user} />
      <main className="ak-wrap ug-page ug-stack ak-support">
        <span className="ak-kicker">My AKIBA account</span>
        <h1>{name || "My account"}</h1>
        <p>Verified email · {user.email}</p>
        {apply && !user.canSell && (!state || state === "rejected") ? (
          <section className="ug-card ug-stack">
            <a href="/dashboard" className="ug-link">
              ← Vendor dashboard
            </a>
            {application?.note && <p className="ug-note">{application.note}</p>}
            <Application name={name} phone={phone} />
          </section>
        ) : (
          <>
            <nav className="ak-modes" aria-label="Buy and sell">
              <a href="/discover">
                <ShoppingBag size={23} />
                <span>
                  Shop<small>Browse products</small>
                </span>
                <ArrowRight size={18} />
              </a>
              {state !== "suspended" && (
                <a href="/dashboard">
                  <Store size={23} />
                  <span>
                    {user.canSell ? "Vendor dashboard" : "Start selling"}
                    <small>Products and events</small>
                  </span>
                  <ArrowRight size={18} />
                </a>
              )}
            </nav>
            {user.staff && (
              <section className="ug-card ug-stack">
                <span className="ak-kicker">Staff tools</span>
                <h2>{roleNames(user.staff)}</h2>
                <div className="ug-row">
                  <StaffLinks user={user} />
                </div>
              </section>
            )}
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
            <section className="ug-card ug-stack">
              <span className="ak-kicker">
                Seller verification{state ? " · " + state : ""}
              </span>
              {state && state !== "approved" && application.note && (
                <p className="ug-note">{application.note}</p>
              )}
              {user.canSell && !user.vendorApproved ? (
                <>
                  <h2>Seller verification is optional</h2>
                  <p>
                    You can publish products and events now. Connect a payout
                    account to receive payments.
                  </p>
                  <div className="ug-row">
                    <a href="/wallet">Mobile Money wallet</a>
                    <a href="/payouts">Stripe payouts</a>
                  </div>
                </>
              ) : user.vendorApproved ? (
                <>
                  <h2>Approved vendor</h2>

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
              ) : (
                <>
                  <h2>Ready to publish?</h2>
                  <p>
                    Use your dashboard to save drafts. Verify your identity and
                    payout details once to publish products and events.
                  </p>
                  <a className="ug-link" href="/account?apply=1">
                    {state === "rejected"
                      ? "Submit corrected details"
                      : "Verify seller details"}{" "}
                    →
                  </a>
                </>
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
