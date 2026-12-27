import { Bookmark, Compass, House, ShoppingBag, Ticket } from "lucide-react";

const links = [
  ["/", "Home", House, ["home"]],
  ["/discover", "Explore", Compass, ["discover", "product", "preview"]],
  ["/events", "Events", Ticket, ["events", "tickets"]],
  ["/vault", "Vault", ShoppingBag, ["library", "vault"]],
  ["/saved", "Saved", Bookmark, ["saved", "wishlists"]],
];

export function MarketplaceLinks({ view }) {
  return links.map(([href, name, Icon, views]) => (
    <a
      key={name}
      href={href}
      aria-current={views.includes(view) ? "page" : undefined}
    >
      <Icon size={19} />
      {name}
    </a>
  ));
}

export function MobileNavigation({ view }) {
  return (
    <nav className="ak-dock" aria-label="Mobile navigation">
      <MarketplaceLinks view={view} />
    </nav>
  );
}
