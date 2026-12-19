import { query, transaction } from "./db";
import { requireValue as check } from "./ak-config";
import { masked } from "./uganda";

export const canReview = (user) =>
  !!user?.email &&
  (process.env.AKIBA_REVIEWERS || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .includes(user.email.toLowerCase());

export async function reviewQueue() {
  const wallets = await query(
    "SELECT handle,display_name,phone,registration,suspended,verified FROM ak_wallets ORDER BY created DESC",
  );
  const cases = await query(
    "SELECT d.order_id,d.reason,w.handle,p.title FROM ak_disputes d JOIN ak_orders o ON o.id=d.order_id JOIN ak_wallets w ON w.member=o.owner JOIN products p ON p.id=o.product WHERE d.status='open' ORDER BY d.created",
  );
  return {
    wallets: wallets.map((w) => ({ ...w, phone: masked(w.phone) })),
    cases,
  };
}

export async function review(user, { action, subject, reason }) {
  check(canReview(user), "Reviewer access required.", 403);
  check(
    typeof reason === "string" && reason.trim() && reason.length <= 500,
    "Include a short review note.",
  );
  await transaction(async (run) => {
    if (["verify", "unverify", "suspend", "restore"].includes(action)) {
      const column = ["verify", "unverify"].includes(action)
        ? "verified"
        : "suspended";
      const rows = await run(
        `UPDATE ak_wallets SET ${column}=$1 WHERE handle=$2 AND member<>$3 RETURNING member`,
        ["verify", "suspend"].includes(action) ? 1 : 0,
        subject,
        user.id,
      );
      check(rows.length, "Another reviewer must review this wallet.", 403);
    } else {
      check(["dismiss", "uphold"].includes(action), "Unknown action.");
      const changed = await run(
        "UPDATE ak_disputes SET status=$1 WHERE order_id=$2 AND status='open' AND order_id IN (SELECT id FROM ak_orders WHERE owner<>$3 AND (buyer IS NULL OR buyer<>$3)) RETURNING order_id",
        action === "dismiss" ? "dismissed" : "upheld",
        subject,
        user.id,
      );
      check(changed.length, "Case unavailable or conflict of interest.", 409);
      if (action === "uphold") {
        await run(
          "UPDATE products SET published=0 WHERE id IN (SELECT product FROM ak_orders WHERE id=$1)",
          subject,
        );
        await run(
          "UPDATE ak_licenses SET revoked=1 WHERE order_id IN (SELECT id FROM ak_orders WHERE id=$1 OR parent=$1)",
          subject,
        );
      }
    }
    await run(
      "INSERT INTO ak_reviews VALUES($1,$2,$3,$4,$5,$6)",
      crypto.randomUUID(),
      user.id,
      action,
      subject,
      reason.trim(),
      Date.now(),
    );
  });
  return { ok: true };
}

export async function importStatements(entries) {
  check(
    Array.isArray(entries) && entries.length > 0 && entries.length <= 500,
    "Provide 1–500 normalized UGX transactions.",
  );
  await transaction(async (run) => {
    for (const row of entries) {
      check(
        row &&
          ["deposit", "payout"].includes(row.kind) &&
          row.currency === "UGX" &&
          /^[a-f0-9-]{36}$/.test(row.reference) &&
          Number.isSafeInteger(row.amount) &&
          row.amount > 0,
        "Invalid settlement entry.",
      );
      const [saved] = await run(
        "INSERT INTO ak_statements VALUES($1,$2,$3,$4) ON CONFLICT(reference) DO UPDATE SET recorded=ak_statements.recorded RETURNING kind,amount",
        row.reference,
        row.kind,
        row.amount,
        Date.now(),
      );
      check(
        saved.kind === row.kind && saved.amount === row.amount,
        "Conflicting settlement reference.",
        409,
      );
    }
  });
}
