// Port of layouts/Admin.tsx and Admin/Nav with Next.js routes and scoped staff links.
import Head from "next/head";
import { useRef } from "react";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Package,
  Ticket,
  MessagesSquare,
  Tags,
  Megaphone,
  ShoppingBag,
  Wallet,
  ChartColumn,
  ShieldCheck,
  KeyRound,
  Settings,
  History,
  ArrowUpRight,
  Menu,
  X,
  ChevronRight,
} from "lucide-react";
import { adminUrl, visibleSections } from "../../lib/admin-pages";
import { roleNames } from "../../lib/permissions";

export const icons = {
  overview: LayoutDashboard,
  users: Users,
  vendors: UserCheck,
  products: Package,
  events: Ticket,
  support: MessagesSquare,
  categories: Tags,
  packages: Megaphone,
  purchases: ShoppingBag,
  payouts: Wallet,
  sales: ChartColumn,
  review: ShieldCheck,
  roles: KeyRound,
  settings: Settings,
  activity: History,
};
function AdminNav({ user, section, close }) {
  const links = visibleSections(user);
  return (
    <>
      <div className="aa-brand">
        <a href="/admin">
          <img width="29" height="32" src="/images/akiba.svg" alt="" /> AKIBA{" "}
          <span>Admin</span>
        </a>
        {close && (
          <button onClick={close} aria-label="Close navigation">
            <X />
          </button>
        )}
      </div>
      <nav aria-label="Administration">
        {links.map(([key, title, , group], i) => {
          const Icon = icons[key];
          return (
            <div key={key}>
              {links[i - 1]?.[3] !== group && (
                <div className="aa-group">{group}</div>
              )}
              <a
                href={adminUrl(key)}
                aria-current={key === section ? "page" : undefined}
              >
                <Icon size={18} />
                {title}
              </a>
            </div>
          );
        })}
      </nav>
      <div className="aa-foot">
        <a href="/account">
          {user.email}
          <small>{roleNames(user.staff)}</small>
        </a>
        <a href="/">
          View marketplace <ArrowUpRight size={15} />
        </a>
        <form action="/api/logout" method="post">
          <button type="submit">Sign out</button>
        </form>
      </div>
    </>
  );
}
export default function Admin({ user, section, title, children }) {
  const drawer = useRef(null);
  const label = visibleSections(user).find(([k]) => k === section)?.[1];
  return (
    <div className="akiba aa">
      <Head>
        <title>{(title || label) + " | AKIBA Admin"}</title>
        <meta name="robots" content="noindex,nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <aside className="aa-side">
        <AdminNav user={user} section={section} />
      </aside>
      <dialog
        ref={drawer}
        className="aa-side"
        onClick={(e) => {
          if (
            e.target === drawer.current &&
            e.clientX > e.target.getBoundingClientRect().right
          )
            drawer.current.close();
        }}
      >
        <AdminNav
          user={user}
          section={section}
          close={() => drawer.current.close()}
        />
      </dialog>
      <main className="aa-main">
        <header className="aa-bar">
          <button
            className="aa-menu"
            onClick={() => drawer.current.showModal()}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <a href="/admin">Admin</a>
          <ChevronRight size={15} />
          {title ? (
            <a href={adminUrl(section)}>{label}</a>
          ) : (
            <span>{label}</span>
          )}
          <a href="/account" className="aa-me" aria-label="My account">
            {user.email.slice(0, 1).toUpperCase()}
          </a>
        </header>
        <div className="aa-content">
          <h1>{title || label}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
