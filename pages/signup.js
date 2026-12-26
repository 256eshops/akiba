import Head from "next/head";
import { Header, Footer } from "../components/Marketplace";
import { digest, member, query } from "../lib/db";

export async function getServerSideProps({ req, res, query: q }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await member(req);
  const [pending] =
    q.finish && req.cookies.registration
      ? await query(
          "SELECT email FROM ak_registrations WHERE token=$1 AND expires>$2",
          digest(req.cookies.registration),
          Date.now(),
        )
      : [];
  const params = new URLSearchParams();
  for (const key of ["next", "product"])
    if (typeof q[key] === "string") params.set(key, q[key]);
  return {
    props: {
      user,
      email: pending?.email || "",
      expired: !!q.expired || (!!q.finish && !pending),
      suffix: params.size ? "?" + params : "",
    },
  };
}
export default function Signup({ user, email, expired, suffix }) {
  return (
    <div className="akiba">
      <Head>
        <title>Create account | AKIBA</title>
      </Head>
      <Header user={user} />
      <main className="ak-wrap ug-page ug-stack ak-support">
        <span className="ak-kicker">Buy and sell</span>
        <h1>Create your AKIBA account</h1>
        <p>
          One sign-in gives you a shopping account and a seller dashboard. You
          can shop and save drafts right away. Verify your seller details before
          publishing or receiving payouts.
        </p>
        {expired && (
          <p role="alert">Registration expired. Verify your email again.</p>
        )}
        {email ? (
          <form
            className="ug-card ug-stack"
            method="post"
            action="/api/auth/register"
          >
            <strong>Verified email · {email}</strong>
            <p>
              This email has no AKIBA account yet. Complete registration to
              continue.
            </p>
            <label>
              Full name
              <input
                required
                name="name"
                autoComplete="name"
                maxLength={100}
                pattern=".*\S.*"
              />
            </label>
            <label className="ak-consent">
              <input required type="checkbox" name="accept" value="yes" />
              <span>
                I accept the <a href="/terms">terms</a> and have read the{" "}
                <a href="/privacy">privacy notice</a>.
              </span>
            </label>
            <button className="ak-cta">Create my account</button>
            <a href="/login">Use another email</a>
          </form>
        ) : (
          <section className="ug-card ug-stack">
            {user && (
              <p>
                Already signed in as {user.email}.{" "}
                <a className="ug-link" href="/account">
                  Go to my account
                </a>
              </p>
            )}
            <a className="ak-cta" href={"/api/auth/signup" + suffix}>
              Continue to verify your email
            </a>
            <a className="ug-link" href={"/login" + suffix}>
              Already registered? Sign in
            </a>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
