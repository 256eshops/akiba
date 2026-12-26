// Staff permissions are separate from a vendor application or a resource invitation.
export const staffRoles = [
  ["admin", "Administrator", "All staff tools, except managing roles."],
  [
    "vendors",
    "Vendor reviewer",
    "Review identities, approve or suspend vendors and block listings.",
  ],
  ["support", "Support agent", "Read reports and reply to customer requests."],
  [
    "payments",
    "Payments reviewer",
    "See purchases, sales and payouts. Review wallets, disputes and failed refunds.",
  ],
  ["catalog", "Catalogue manager", "Manage categories and promotion packages."],
];
export const keys = staffRoles.map(([key]) => key);
export function rolesFrom(row) {
  if (row?.superadmin) return ["superadmin"];
  return keys.filter((key) => !!row?.[key]);
}
export function can(user, permission) {
  const roles = user?.staff;
  if (!Array.isArray(roles)) return false;
  if (permission === "roles") return roles.includes("superadmin");
  return (
    keys.includes(permission) &&
    (roles.includes("superadmin") ||
      roles.includes("admin") ||
      roles.includes(permission))
  );
}
export function roleNames(roles) {
  if (roles.includes("superadmin")) return "Superadmin";
  return (
    staffRoles
      .filter(([key]) => roles.includes(key))
      .map(([, label]) => label)
      .join(", ") || "No staff access"
  );
}
