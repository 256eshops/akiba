import { useRef } from "react";
import {
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  GraduationCap,
  LayoutDashboard,
  Package,
  CalendarDays,
  Wallet,
  Users,
  BarChart3,
  Tags,
  Settings,
  LifeBuoy,
  Heart,
  Ticket,
  BookOpen,
  ShoppingBag,
  ShieldCheck,
  Receipt,
  Store,
  Gift,
} from "lucide-react";
import { MobileNavigation } from "./MarketplaceNavigation";
import AccountMenu from "./AccountMenu";
import SaleAlerts from "./SaleAlerts";
import { roleNames } from "../lib/permissions";

const customer = (user) => [
  ["account", "Overview", "/account", LayoutDashboard],
  ["courses", "My learning", "/scholar/learning", GraduationCap],
  ["vault", "Mobile Money orders", "/vault", ShoppingBag],
  ["library", "USD & free orders", "/library", BookOpen],
  ["tickets", "My tickets", "/events/tickets", Ticket],
  ["saved", "Saved products", "/saved", Heart],
  ["charge", "Card charges", "/charge", Receipt],
  ["affiliate", "My referrals", "/earn?view=affiliate", Gift],
  ...(!user.canSell
    ? [["wallet", "Mobile Money wallet", "/wallet", Wallet]]
    : []),
  [
    "personal",
    "Account",
    null,
    Settings,
    [
      ["settings", "Settings", "/settings"],
      ["password", "Account security", "/settings/password"],
      ["advanced", "Devices & sessions", "/settings/advanced"],
    ],
  ],
  ["support", "Get support", "/support", LifeBuoy],
];
const business = [
  [
    "finance",
    "Sales & payouts",
    null,
    Wallet,
    [
      ["sales", "USD sales", "/dashboard/sales"],
      ["earnings", "UGX earnings", "/earn?view=vendor"],
      ["wallet", "Mobile Money wallet", "/wallet"],
      ["payouts", "Stripe payouts", "/payouts"],
      ["payments", "Payout method", "/settings/payments"],
      ["taxes", "Tax center", "/payouts/taxes"],
    ],
  ],
  [
    "reporting",
    "Analytics",
    null,
    BarChart3,
    [
      ["audience", "Audience", "/dashboard/audience"],
      ["churn", "Membership churn", "/dashboard/churn"],
    ],
  ],
  [
    "people",
    "Customers & team",
    null,
    Users,
    [
      ["customers", "Customers", "/customers"],
      ["followers", "Followers", "/followers"],
      ["team", "Team members", "/settings/team"],
      ["collaborators", "Collaborators", "/collaborators"],
    ],
  ],
  [
    "marketing",
    "Marketing",
    null,
    Tags,
    [
      ["premium", "Premium promotions", "/premium"],
      ["discounts", "Discounts", "/checkout/discounts"],
      ["upsells", "Upsells", "/checkout/upsells"],
      ["emails", "Emails", "/emails"],
      ["workflows", "Workflows", "/workflows"],
      ["affiliates", "Affiliates", "/affiliates"],
      ["widgets", "Widgets", "/widgets"],
    ],
  ],
  [
    "shop",
    "Store settings",
    null,
    Store,
    [
      ["profile", "Seller profile", "/profile"],
      ["verification", "Seller verification", "/account?apply=1"],
      ["piracy_reports", "Piracy reports", "/dashboard/piracy_reports"],
    ],
  ],
];

function vendor(user) {
  return [
    ["dashboard", "Overview", "/dashboard", LayoutDashboard],
    ["products", "My products", "/products", Package],
    ["courses", "Course studio", "/scholar/studio", GraduationCap],
    ["events", "My events", "/events/manage", CalendarDays],
    ...(user.canSell
      ? business
      : [
          [
            "verification",
            "Seller verification",
            "/account?apply=1",
            ShieldCheck,
          ],
        ]),
    ["support", "Vendor support", "/support?view=vendor", LifeBuoy],
  ];
}

function linksFor(items, active) {
  return items.map(([key, label, url, Icon, children]) => {
    if (children) {
      const selected = children.some(([k]) => k === active);
      return (
        <details key={key} open={selected}>
          <summary>
            <Icon size={18} />
            {label}
            <ChevronDown size={15} />
          </summary>
          <div>{linksFor(children, active)}</div>
        </details>
      );
    }
    return (
      <a
        key={key}
        href={url}
        aria-current={key === active ? "page" : undefined}
      >
        {Icon && <Icon size={18} />}
        {label}
      </a>
    );
  });
}
export default function Workspace({ area, user, active, items, children }) {
  const drawer = useRef(null);
  const admin = area === "Admin";
  const links = items || (area === "Vendor" ? vendor(user) : customer(user));
  const current = links
    .flatMap((row) => row[4] || [row])
    .find(([key]) => key === active);
  const sidebar = (mobile) => (
    <>
      <div className="aa-brand">
        <a href={links[0][2]}>
          <img width="29" height="32" src="/images/akiba.svg" alt="" />
          AKIBA <span>{area}</span>
        </a>
        {mobile && (
          <button
            aria-label="Close navigation"
            onClick={() => drawer.current.close()}
          >
            <X size={20} />
          </button>
        )}
      </div>
      <nav aria-label={area + " navigation"}>{linksFor(links, active)}</nav>
      <div className="aa-foot">
        {admin && <small>{roleNames(user.staff)}</small>}
        <a href="/">
          View marketplace <ArrowUpRight size={16} />
        </a>
      </div>
    </>
  );
  return (
    <div className={"akiba aa ak-workspace" + (admin ? "" : " ak-personal")}>
      <aside className="aa-side">{sidebar(false)}</aside>
      <dialog
        ref={drawer}
        aria-label={area + " menu"}
        className="aa-side"
        onClick={(e) => {
          if (
            e.target === drawer.current &&
            e.clientX > drawer.current.getBoundingClientRect().right
          )
            drawer.current.close();
        }}
      >
        {sidebar(true)}
      </dialog>
      <div className="aa-main">
        <header className="aa-bar">
          <button
            className="aa-menu"
            aria-label="Open navigation"
            onClick={() => drawer.current.showModal()}
          >
            <Menu size={22} />
          </button>
          <a href={links[0][2]}>{area}</a>
          <ChevronRight size={15} />
          <span>{current?.[1] || "Overview"}</span>
          <div className="ak-space-actions">
            {area === "Vendor" && user.canSell && (
              <SaleAlerts key={user.id} member={user.id} />
            )}
            <AccountMenu user={user} area={area} />
          </div>
        </header>
        {children}
      </div>
      <MobileNavigation view={area === "Customer" ? active : undefined} />
    </div>
  );
}
