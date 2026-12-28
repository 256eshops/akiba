import { PageIntro } from "../components/PageIntro";
import { verificationRequired } from "../lib/seller-settings";
import { ArrowRight, Check, Megaphone } from "lucide-react";
import { Header, Footer } from "../components/Marketplace";
import ShareHead from "../components/ShareHead";
import { member } from "../lib/db";
import { plans, methods, promotionsReady } from "../lib/promotions";
import { shareOrigin } from "../lib/app-origin.mjs";
import { ugx } from "../lib/market";

export async function getServerSideProps({ req, res }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  return {
    props: {
      user,
      origin: shareOrigin(req.headers),
      required: await verificationRequired(),
      offers: await plans(),
      enabled:
        Object.values(methods()).some(Boolean) && (await promotionsReady()),
    },
  };
}
export default function Sell({ user, origin, offers, enabled, required }) {
  return (
    <div className="akiba">
      <ShareHead
        origin={origin}
        path="/sell"
        title="Sell on AKIBA"
        description="List your product for free and pay commission when it sells."
      />
      <Header view="sell" user={user} />
      <main className="ak-wrap ak-selling">
        <PageIntro
          title="Sell on AKIBA"
          art="journal"
          description={
            required
              ? "Sell products and host events with your AKIBA account. Save drafts now and verify your details to publish and get paid."
              : "Sign in to publish products and host events. Connect a payout account to get paid."
          }
        >
          <div className="ug-row ak-seller-entry">
            {user ? (
              <a
                className="ak-cta"
                href={
                  user.vendorStatus === "suspended" ? "/account" : "/dashboard"
                }
              >
                {user.vendorStatus === "suspended"
                  ? "View account"
                  : user.canSell
                    ? "Vendor dashboard"
                    : "Start selling"}{" "}
                <ArrowRight size={18} />
              </a>
            ) : (
              <>
                <a className="ak-cta" href="/api/auth/google?next=/dashboard">
                  Continue with Google
                </a>
                <a href="/signup?next=/dashboard">Create account</a>
                <a href="/login?next=/dashboard">Sign in</a>
              </>
            )}
          </div>
        </PageIntro>
        {!user && (
          <p className="ug-note">
            Email unavailable at sign-up? If you used Google before, choose
            Continue with Google. For an existing password,{" "}
            <a className="ug-link" href="/login?next=/dashboard">
              sign in or reset it
            </a>
            .
          </p>
        )}
        <div className="ak-offers">
          <section className="ak-standard">
            <span className="ak-kicker">Standard</span>
            <h2>No upfront fee</h2>
            <p>Pay commission only when you make a sale.</p>
            <ul>
              <li>
                <Check /> List and share your products
              </li>
              <li>
                <Check /> Get discovered in Explore
              </li>
              <li>
                <Check /> Track sales in your dashboard
              </li>
            </ul>
            <a href="/pricing">See commission rates</a>
          </section>
          {offers.length > 0 && (
            <section>
              <span className="ak-kicker">
                <Megaphone size={17} /> Optional Premium
              </span>
              <h2>Feature a product</h2>
              <p>
                Promote one published product in the rotating Sponsored spots on
                Home and Explore. Standard commission still applies.
              </p>
              {!enabled && <small>Premium billing is currently offline.</small>}
              {offers.map(({ plan, amount, name, description }) => (
                <div className="ak-plan-line" key={plan}>
                  <span>{name}</span>
                  <b>
                    {ugx(amount)} {plan}
                  </b>
                  {description && (
                    <small className="ak-plan-description">{description}</small>
                  )}
                </div>
              ))}
              <a
                className="ak-cta"
                href={
                  user && !user.canSell
                    ? "/account?apply=1"
                    : user
                      ? "/premium"
                      : "/login?next=/premium"
                }
              >
                {user && !user.canSell
                  ? "Check seller verification"
                  : user
                    ? "Choose a product"
                    : "Log in to promote a product"}{" "}
                <ArrowRight size={18} />
              </a>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
