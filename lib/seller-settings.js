import { randomUUID } from "node:crypto";
import { can } from "./permissions";
import { query, transaction } from "./db";
import { databaseConfigured } from "./database-config.mjs";
import { requireValue as check } from "./ak-config";
import { verificationOptionalSql } from "./seller-policy";

export async function verificationRequired() {
  if (!databaseConfigured()) return true;
  const [row] = await query(`SELECT ${verificationOptionalSql} AS optional`);
  return !row.optional;
}

export async function saveVerification(user, { required, previous }) {
  check(user, "Sign in first.", 401);
  check(can(user, "admin"), "Administrator access required.", 403);
  check(
    typeof required === "boolean" && previous === !required,
    "Choose a different verification setting.",
  );
  return transaction(async (run) => {
    await run(
      "INSERT INTO ak_runtime(name,setting) VALUES('seller-verification','required') ON CONFLICT DO NOTHING",
    );
    const [changed] = await run(
      "UPDATE ak_runtime SET setting=$1 WHERE name='seller-verification' AND setting=$2 RETURNING name",
      required ? "required" : "optional",
      previous ? "required" : "optional",
    );
    check(
      changed,
      "Another administrator changed this setting. Reload the page.",
      409,
    );
    await run(
      "INSERT INTO ak_reviews VALUES($1,$2,$3,$4,$5,$6)",
      randomUUID(),
      user.id,
      "seller-verification",
      "settings",
      required
        ? "Required seller verification for publishing and payouts."
        : "Made seller verification optional for publishing and payouts.",
      Date.now(),
    );
    return { required };
  });
}
