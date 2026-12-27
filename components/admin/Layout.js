// Port of layouts/Admin.tsx and Admin/Nav with Next.js routes and scoped staff links.
import Head from "next/head";
import Workspace from "../Workspace";
import {
  GraduationCap,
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
} from "lucide-react";
import { adminUrl, visibleSections } from "../../lib/admin-pages";

export const icons = {
  overview: LayoutDashboard,
  users: Users,
  vendors: UserCheck,
  products: Package,
  events: Ticket,
  courses: GraduationCap,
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
export default function Admin({ user, section, title, children }) {
  const entries = visibleSections(user);
  const label = entries.find(([key]) => key === section)?.[1];
  const group = (name) =>
    entries
      .filter(([, , , category]) => name === category)
      .map(([key, text]) => [key, text, adminUrl(key), icons[key]]);
  const items = [...group("Workspace")];
  for (const [name, Icon] of [
    ["Catalogue", Package],
    ["Finance", Wallet],
  ]) {
    const rows = group(name);
    if (rows.length > 1) items.push([name, name, null, Icon, rows]);
    else items.push(...rows);
  }
  items.push(...group("Administration"));
  return (
    <Workspace area="Admin" user={user} active={section} items={items}>
      <Head>
        <title>{(title || label) + " | AKIBA Admin"}</title>
        <meta name="robots" content="noindex,nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <main className="aa-content">
        <h1>{title || (section === "overview" ? "Admin dashboard" : label)}</h1>
        {children}
      </main>
    </Workspace>
  );
}
