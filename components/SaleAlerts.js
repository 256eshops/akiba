import { useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { ugx } from "../lib/market";
import { money } from "../lib/price";

function Alert({ item }) {
  const card = item.currency === "USD",
    affiliate = item.role === "affiliate";
  const label = affiliate
    ? "Referral commission"
    : item.stage === "deposit"
      ? "New deposit"
      : item.stage === "balance"
        ? "Balance received"
        : "New sale";
  return (
    <a
      href={
        card
          ? "/dashboard/sales"
          : affiliate
            ? "/earn?view=affiliate"
            : "/earn?view=vendor"
      }
    >
      <strong>
        {!card && item.mode !== "live" ? "Test · " : ""}
        {label} · {card ? money(item.amount) : ugx(item.amount)}
      </strong>
      <span>{item.title}</span>
      <small>
        {new Date(Number(item.created)).toLocaleString("en-GB", {
          timeZone: "Africa/Kampala",
          dateStyle: "medium",
          timeStyle: "short",
        })}{" "}
        · {item.status}
      </small>
    </a>
  );
}

export default function SaleAlerts({ member }) {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [failed, setFailed] = useState(false);
  const [toast, setToast] = useState(null);
  const [seen, setSeen] = useState(null);
  const root = useRef(null);
  const key = "akiba:last-sale:" + member;
  const latest = alerts[0]?.id;
  useEffect(() => {
    let last,
      stopped = false,
      busy = false;
    try {
      setSeen(localStorage.getItem(key));
    } catch {}
    async function check() {
      if (document.hidden || busy || stopped) return;
      busy = true;
      try {
        const r = await fetch("/api/sale-alerts", { cache: "no-store" });
        if (r.status === 401) {
          setAlerts([]);
          setToast(null);
          stopped = true;
          return;
        }
        if (!r.ok) throw Error();
        const result = await r.json();
        if (stopped) return;
        if (result.member !== member) {
          setAlerts([]);
          setToast(null);
          stopped = true;
          return;
        }
        setFailed(false);
        const first = result.alerts[0];
        if (
          first &&
          last !== undefined &&
          first.id !== last &&
          Number(first.created) > Date.now() - 120000
        )
          setToast(first);
        last = first?.id || null;
        setAlerts(result.alerts);
      } catch {
        if (!stopped) setFailed(true);
      } finally {
        busy = false;
      }
    }
    check();
    const timer = setInterval(() => {
      if (!stopped) check();
    }, 12000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [key, member]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!open) return;
    if (latest) {
      setSeen(latest);
      try {
        localStorage.setItem(key, latest);
      } catch {}
    }
    function close(e) {
      if (
        e.key === "Escape" ||
        (e.type === "pointerdown" && !root.current?.contains(e.target))
      )
        setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open, latest, key]);
  const unread = !!latest && latest !== seen;
  return (
    <div ref={root} className="ak-sale-alert">
      <button
        aria-label={
          unread ? "Sale notifications, unread" : "Sale notifications"
        }
        aria-expanded={open}
        onClick={() => {
          setToast(null);
          setOpen(!open);
        }}
      >
        <Bell size={21} />
        {unread && <i />}
      </button>
      {open && (
        <section className="ak-inbox">
          <h3>Sale notifications</h3>
          <small>Your earnings after fees</small>
          {failed ? (
            <p>Unable to refresh sales.</p>
          ) : (
            !alerts.length && (
              <p>Your confirmed sales and commissions will appear here.</p>
            )
          )}
          {alerts.map((item) => (
            <Alert item={item} key={item.id} />
          ))}
        </section>
      )}
      {!open && toast && (
        <div className="ak-inbox ak-toast" role="status">
          <Alert item={toast} />
          <button aria-label="Dismiss" onClick={() => setToast(null)}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
