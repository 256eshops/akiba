import Head from "next/head";
import { load } from "../lib/store";
import Shop from "../components/Shop";
import Business from "../components/Business";
import Account from "../components/Account";
import { Form } from "../components/Shared";
export async function getServerSideProps(ctx) {
  return load(ctx);
}
const menu = [
  ["Dashboard", "/dashboard"],
  ["Products", "/products"],
  ["Customers", "/customers"],
  ["Sales", "/dashboard/sales"],
  ["Payouts", "/payouts"],
  ["Analytics", "/dashboard/audience"],
  ["Churn", "/dashboard/churn"],
  ["Followers", "/followers"],
  ["Emails", "/emails"],
  ["Workflows", "/workflows"],
  ["Discounts", "/checkout/discounts"],
  ["Upsells", "/checkout/upsells"],
  ["Affiliates", "/affiliates"],
  ["Collaborators", "/collaborators"],
  ["Widgets", "/widgets"],
  ["Piracy reports", "/dashboard/piracy_reports"],
  ["Settings", "/settings"],
  ["Help", "/help"],
];
const settings = [
  ["Settings", "/settings"],
  ["Profile", "/profile"],
  ["Password", "/settings/password"],
  ["Team", "/settings/team"],
  ["Payout method", "/settings/payments"],
  ["Social connections", "/settings/social_connections"],
  ["Advanced", "/settings/advanced"],
];
export default function Store(props) {
  const { view, user } = props;
  const account = [
    "settings",
    "profile",
    "creator",
    "social_connections",
    "advanced",
    "password",
    "forgot",
    "login",
    "signup",
  ].includes(view);
  const shop = [
    "discover",
    "product",
    "products",
    "edit",
    "checkout",
    "library",
    "wishlists",
  ].includes(view);
  const seller =
    user &&
    ![
      "discover",
      "product",
      "checkout",
      "creator",
      "library",
      "wishlists",
      "login",
      "signup",
      "forgot",
      "charge",
    ].includes(view);
  if (["signup", "login", "forgot"].includes(view))
    return (
      <div className="store flex">
        <Head>
          <title>
            {view === "login"
              ? "Log in"
              : view === "signup"
                ? "Sign up"
                : "Reset password"}{" "}
            | Gumroad
          </title>
        </Head>
        <div className="flex-1 min-w-0">
          <header className="border-b p-8 sm:p-16">
            <div className="flex justify-between items-center">
              <a href="/">
                <img src="/images/logo.svg" alt="Gumroad" width="165" />
              </a>
              <a
                className="underline"
                href={
                  (view === "login" ? "/signup" : "/login") +
                  "?" +
                  new URLSearchParams({
                    next: props.next,
                    product: props.product,
                  })
                }
              >
                {view === "login" ? "Sign up" : "Log in"}
              </a>
            </div>
            <h1 className="mt-12">
              {view === "login"
                ? "Log in"
                : view === "signup"
                  ? "Start selling"
                  : "Reset password"}
            </h1>
          </header>
          <main>
            <Account {...props} />
          </main>
        </div>
        <div className="relative hidden w-[40vw] border-l lg:block">
          <img
            src="/images/auth/background.png"
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      </div>
    );
  const Component = account ? Account : shop ? Shop : Business;
  return (
    <div className={"store " + (seller ? "seller" : "")}>
      <Head>
        <title>
          {(view === "product"
            ? props.rows[0].title
            : view.replaceAll("_", " ")) + " | Gumroad"}
        </title>
      </Head>
      {seller && (
        <aside className="sidebar">
          <a href="/dashboard">
            <img width="145" src="/images/logo.svg" alt="Gumroad" />
          </a>
          {menu.map(([title, href]) => (
            <a
              key={href}
              className={href.split("/").pop() === view ? "active" : ""}
              href={href}
            >
              {title}
            </a>
          ))}
        </aside>
      )}
      <div className="min-w-0">
        <nav className="topbar">
          {!seller && (
            <a href="/" className="mr-auto">
              <img width="150" src="/images/logo.svg" alt="Gumroad" />
            </a>
          )}
          <a href="/discover">Discover</a>
          <a href="/checkout">Cart</a>
          {user ? (
            <>
              {!seller && <a href="/dashboard">Dashboard</a>}
              <a href="/library">Library</a>
              <a href="/wishlists">Wishlists</a>
              <Form action="logout" label="Log out" />
            </>
          ) : (
            <>
              <a href="/login">Log in</a>
              <a className="btn" href="/signup">
                Start selling
              </a>
            </>
          )}
        </nav>
        <main>
          {seller && (account || ["team", "payments"].includes(view)) && (
            <div className="chips">
              {settings.map(([label, path]) => (
                <a href={path} key={path}>
                  {label}
                </a>
              ))}
            </div>
          )}
          <Component {...props} />
        </main>
      </div>
    </div>
  );
}
