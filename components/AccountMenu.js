import { useEffect, useRef, useState, useId } from "react";
import {
  UserRound,
  ChevronDown,
  Check,
  ShoppingBag,
  Store,
  ShieldCheck,
  LogOut,
  LifeBuoy,
  KeyRound,
} from "lucide-react";

export function spacesFor(user) {
  if (!user) return [];
  return [
    {
      area: "Customer",
      label: "Customer dashboard",
      url: "/account",
      Icon: ShoppingBag,
    },
    ...(user.roles.includes("vendor")
      ? [
          {
            area: "Vendor",
            label: "Vendor dashboard",
            url: "/dashboard",
            Icon: Store,
          },
        ]
      : []),
    ...(user.staff?.length
      ? [
          {
            area: "Admin",
            label: "Admin dashboard",
            url: "/admin",
            Icon: ShieldCheck,
          },
        ]
      : []),
  ];
}

export default function AccountMenu({ user, area, sell }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null),
    trigger = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function outside(e) {
      if (!root.current?.contains(e.target)) setOpen(false);
    }
    function escape(e) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const next = sell ? "?next=/dashboard" : "";
  return (
    <div className="ak-account" ref={root}>
      <button
        type="button"
        ref={trigger}
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">
          {user ? (
            user.email.slice(0, 1).toUpperCase()
          ) : (
            <UserRound size={20} />
          )}
        </span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div id={id} className="ak-menu">
          {user ? (
            <>
              <div className="ak-identity">
                <small>Signed in as</small>
                <strong>{user.email}</strong>
              </div>
              {spacesFor(user).map(({ area: key, label, url, Icon }) => (
                <a
                  key={key}
                  href={url}
                  aria-current={area === key ? "true" : undefined}
                >
                  <Icon size={18} />
                  {label}
                  {area === key && <Check size={16} />}
                </a>
              ))}
              <hr />
              <a href="/settings/password">
                <KeyRound size={18} />
                Account security
              </a>
              <form action="/api/logout" method="post">
                <button type="submit">
                  <LogOut size={18} />
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <a href={"/api/auth/google" + next}>
                <KeyRound size={18} />
                Continue with Google
              </a>
              <a href={"/login" + next}>
                <UserRound size={18} />
                Sign in
              </a>
              <a href={"/signup" + next}>
                <ShoppingBag size={18} />
                Create account
              </a>
              <hr />
              <a href="/help">
                <LifeBuoy size={18} />
                Help center
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}
