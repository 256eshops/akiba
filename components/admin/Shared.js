import { eventTime } from "../../lib/event-format";
import { money } from "../../lib/price";
import { ugx } from "../../lib/market";
import { can } from "../../lib/permissions";
import { adminUrl } from "../../lib/admin-pages";
export function price(currency, amount) {
  return !Number(amount)
    ? "Free"
    : currency === "UGX"
      ? ugx(Number(amount))
      : money(amount);
}
export function Stamp({ date }) {
  return date ? (
    <time dateTime={new Date(Number(date)).toISOString()}>
      {eventTime(date)} EAT
    </time>
  ) : null;
}
export function State({ value }) {
  return (
    <span className="aa-state" data-state={value}>
      {value}
    </span>
  );
}
export function Seller({ item, children }) {
  return can(item.viewer, "admin") ? (
    <a href={adminUrl("users", item.owner)}>{children}</a>
  ) : can(item.viewer, "vendors") ? (
    <a href={"/admin/vendors?member=" + item.owner}>{children}</a>
  ) : (
    <span>{children}</span>
  );
}
