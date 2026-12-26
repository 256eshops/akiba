import { can } from "../lib/permissions";
export default function StaffLinks({ user }) {
  return (
    <>
      {!!user?.staff?.length && <a href="/admin">Admin dashboard</a>}
      {can(user, "roles") && <a href="/admin/roles">Manage user roles</a>}
      {can(user, "vendors") && <a href="/admin/vendors">Vendor applications</a>}
      {can(user, "support") && <a href="/support?queue=1">Support inbox</a>}
      {can(user, "payments") && <a href="/review">Payment reviews</a>}
      {can(user, "catalog") && (
        <>
          <a href="/admin/categories">Manage categories</a>
          <a href="/admin/packages">Manage packages</a>
        </>
      )}
    </>
  );
}
