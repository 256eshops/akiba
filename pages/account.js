import { Print } from "../components/PageIntro";
import {
  ArrowRight,
  Bookmark,
  Store,
  Compass,
  GraduationCap,
} from "lucide-react";
import Head from "next/head";
import { useState } from "react";
import Workspace from "../components/Workspace";
import VendorForm from "../components/VendorForm";
import { member, query, profilesReady } from "../lib/db";
import { privateProfile } from "../lib/vendor-profile";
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
  const [customer] = await query(
    "SELECT full_name FROM ak_customers WHERE member=$1",
    user.id,
  );
  if (!apply) {
    const recent = await query(
      `SELECT * FROM (
      SELECT p.title, r.created, 'library' AS source, r.id FROM receipts r JOIN products p ON p.id=r.product WHERE r.buyer=$1 AND r.state='paid' AND r.archived=0
      UNION ALL SELECT e.title,b.created,'ticket',b.id FROM ak_bookings b JOIN ak_events e ON b.event_id=e.id WHERE b.buyer=$1 AND b.state='confirmed'
      UNION ALL SELECT p.title,o.created,'vault',o.id FROM ak_orders o JOIN products p ON p.id=o.product WHERE o.buyer=$1 AND o.stage<>'event' AND o.status='paid'
      ) recent ORDER BY created DESC LIMIT 4`,
      user.id,
    );
    return { props: { user, name: customer?.full_name || "", recent } };
  }
  const ready = await profilesReady();
  const [application] = await query(
    "SELECT state,note,submitted,wallet_phone FROM ak_vendor_applications WHERE member=$1 ORDER BY submitted DESC LIMIT 1",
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
      ready,
      profile: ready ? await privateProfile(user.id) : null,
      saved: q.saved === "1",
      name: customer?.full_name || "",
      phone: wallet?.phone || "",
    },
  };
}

function Photo({ label, kind, exists, required }) {
  return (
    <div className="ug-stack">
      <label>
        {label}
        <input
          name={kind}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={required && !exists}
        />
      </label>
      {!!exists && (
        <div className="ug-row">
          <a
            href={"/api/vendor-photo?kind=" + kind}
            target="_blank"
            rel="noreferrer"
          >
            View saved photo
          </a>
          <label className="ak-consent">
            <input
              type="checkbox"
              name={kind === "portrait" ? "removePortrait" : "removeDocument"}
            />
            Remove saved photo
          </label>
        </div>
      )}
    </div>
  );
}
function Application({ name, phone, profile, optional, ready }) {
  const data = profile?.details || {};
  const [company, setCompany] = useState(data.kind === "business");
  return (
    <VendorForm>
      <input type="hidden" name="version" value={profile?.version || 0} />
      <h2>Complete your seller profile</h2>
      <p>
        {ready && "Save a private draft and finish later. "}When you submit this
        form, AKIBA reviewers can check your identity, resolve complaints and
        confirm who should be paid. Never share PINs or passwords.
      </p>
      <label>
        Applicant type
        <select
          name="kind"
          defaultValue={data.kind || "individual"}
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
          defaultValue={data.name ?? name}
          autoComplete="name"
          required
          maxLength={120}
        />
      </label>
      {ready && (
        <>
          <label>
            Date of birth
            <input
              type="date"
              name="birthDate"
              min="1900-01-01"
              autoComplete="bday"
              defaultValue={data.birthDate}
              required
            />
          </label>
          <label>
            Gender (optional)
            <input name="gender" maxLength={40} defaultValue={data.gender} />
          </label>
        </>
      )}
      {company && (
        <>
          <label>
            Registered business name
            <input
              name="business"
              defaultValue={data.business}
              required
              maxLength={120}
            />
          </label>
          <label>
            Business registration number
            <input
              name="registration"
              defaultValue={data.registration}
              required
              maxLength={120}
            />
          </label>
        </>
      )}
      <label>
        Country
        <input
          name="country"
          autoComplete="country-name"
          defaultValue={data.country ?? "Uganda"}
          required
          maxLength={80}
        />
      </label>
      <label>
        City or district
        <input
          name="city"
          defaultValue={data.city}
          autoComplete="address-level2"
          required
          maxLength={80}
        />
      </label>
      <label>
        Phone with country code
        <input
          name="phone"
          defaultValue={data.phone}
          type="tel"
          placeholder="+256…"
          autoComplete="tel"
          required
          maxLength={30}
        />
      </label>
      <label>
        What products or events will you offer?
        <textarea
          required
          name="goods"
          defaultValue={data.goods}
          rows={3}
          maxLength={300}
        />
      </label>
      <label>
        Legal name on the payout account
        <input
          required
          name="beneficiary"
          defaultValue={data.beneficiary ?? (company ? "" : name)}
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
          defaultValue={phone || data.wallet || ""}
          placeholder="+256…"
        />
      </label>
      <small>
        Required for Mobile Money sales. Use a number registered to the
        beneficiary. You must also verify it by SMS when linking the wallet. For
        USD payouts, complete Stripe onboarding.
      </small>
      {ready && (
        <>
          <h3>Private identity photos</h3>
          <small>
            JPG, PNG or WebP up to 15 MB each. Use a clear photo of the side
            with your name and picture. Only you and authorised reviewers can
            see submitted photos. AKIBA removes them after approval or
            rejection.
          </small>
          <Photo
            kind="portrait"
            label="Seller photo (optional)"
            exists={profile?.portrait}
          />
          <label>
            Government ID type
            <select name="idType" required defaultValue={data.idType || ""}>
              <option value="">Choose an ID type</option>
              <option>National ID</option>
              <option>Passport</option>
              <option>Driving licence</option>
            </select>
          </label>
          <Photo
            kind="document"
            label="ID photo"
            exists={profile?.document}
            required
          />
        </>
      )}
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
      {ready && (
        <button value="saveProfile" formNoValidate>
          Save and finish later
        </button>
      )}
      <button value={ready ? "completeProfile" : "apply"} className="ak-cta">
        {ready && optional ? "Complete profile" : "Submit for review"}
      </button>
    </VendorForm>
  );
}
function CustomerHome({ user, name, recent }) {
  return (
    <Workspace area="Customer" user={user} active="account">
      <Head>
        <title>Customer dashboard | AKIBA</title>
      </Head>
      <main className="ak-customer">
        <div className="ak-customer-intro">
          <div>
            <span className="ak-kicker">Customer dashboard</span>
            <h1>{name || "My account"}</h1>
            <p>{user.email}</p>
          </div>
          <a className="ak-cta" href="/discover">
            <Compass size={18} />
            Explore products
          </a>
        </div>
        <section>
          <h2>My purchases</h2>
          <div className="ak-customer-cards">
            {[
              ["wallet", "Mobile Money orders", "Open vault", "/vault"],
              ["journal", "USD & free orders", "Open library", "/library"],
              ["tickets", "Event tickets", "View tickets", "/events/tickets"],
            ].map(([art, label, text, url]) => (
              <a href={url} key={url}>
                <Print art={art} />
                <strong>{label}</strong>
                <span>
                  {text}
                  <ArrowRight size={16} />
                </span>
              </a>
            ))}
          </div>
        </section>
        <nav className="sc-entry" aria-label="Scholar courses">
          <a href="/scholar/learning">
            <GraduationCap size={20} />
            My learning <ArrowRight size={16} />
          </a>
          <a href="/scholar">Browse courses</a>
        </nav>
        <section className="ak-recent">
          <h2>Recent purchases</h2>
          {recent.length ? (
            recent.map(({ title, source, id }) => {
              const [label, url] =
                source === "ticket"
                  ? ["Ticket", "/events/tickets/" + id]
                  : source === "vault"
                    ? ["Mobile Money", "/vault"]
                    : ["Library", "/library/purchase/" + id];
              return (
                <a key={source + id} href={url}>
                  <span>
                    <small>{label}</small>
                    {title}
                  </span>
                  <ArrowRight size={18} />
                </a>
              );
            })
          ) : (
            <p>Your latest purchases and confirmed tickets will appear here.</p>
          )}
        </section>
        <div className="ak-customer-links">
          {user.vendorStatus !== "suspended" && (
            <a href="/account?apply=1">
              <Store size={18} />
              {user.vendorApproved || user.vendorStatus === "pending"
                ? "Seller verification"
                : "Complete seller profile"}
              <ArrowRight size={16} />
            </a>
          )}
          <a href="/saved">
            <Bookmark size={18} />
            Saved products
            <ArrowRight size={16} />
          </a>
          {user.vendorStatus === "suspended" ? (
            <a href="/account?apply=1">
              Seller access suspended · View details
            </a>
          ) : (
            <a href="/dashboard">
              <Store size={18} />
              {user.canSell ? "Vendor dashboard" : "Start selling"}
              <ArrowRight size={16} />
            </a>
          )}
        </div>
      </main>
    </Workspace>
  );
}
export default function Account({
  user,
  application,
  ready,
  profile,
  saved,
  apply,
  name,
  phone,
  recent,
}) {
  if (!apply) return <CustomerHome {...{ user, name, recent }} />;
  const state = application?.state;
  const suspended = user.vendorStatus === "suspended";
  return (
    <Workspace
      area={suspended ? "Customer" : "Vendor"}
      user={user}
      active={suspended ? "account" : "verification"}
    >
      <Head>
        <title>Seller verification | AKIBA</title>
      </Head>
      <main className="ak-wrap ug-page ug-stack ak-support">
        <h1>Seller verification</h1>
        <section className="ug-card ug-stack">
          {saved && !!profile && !profile.application && (
            <p role="status">
              Draft saved. You can finish your profile here later.
            </p>
          )}
          {state && !suspended && state !== "pending" && (
            <span className="ak-kicker">{state}</span>
          )}
          {state && state !== "approved" && application.note && (
            <p className="ug-note">{application.note}</p>
          )}
          {user.canSell && !user.vendorApproved && (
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
          )}
          {suspended ? (
            <p>
              Publishing and vendor payouts are paused.{" "}
              <a href="/support">Contact support to appeal</a>.
            </p>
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
            <>
              <h2>
                {profile?.application
                  ? "Profile complete"
                  : "Application received"}
              </h2>
              <p>
                {user.canSell
                  ? "Selling is automatically enabled. Identity and payout checks are pending."
                  : "Application received. A reviewer must check your identity and payout details before you can publish. Check here for the decision."}
              </p>
            </>
          ) : (
            <Application
              name={name}
              phone={phone}
              profile={profile}
              ready={ready}
              optional={user.canSell}
            />
          )}
        </section>
      </main>
    </Workspace>
  );
}
