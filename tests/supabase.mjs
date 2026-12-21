import test from "node:test";
import assert from "node:assert/strict";
import { databaseUrl, postgresOptions } from "../lib/database-config.mjs";
import { createClient as browser } from "../utils/supabase/client.mjs";
import { createClient as server } from "../utils/supabase/server.mjs";
import { paymentMode } from "../lib/ak-config.js";

test("Only private database settings select PostgreSQL", () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" };
  assert.equal(databaseUrl(env), "");
  env.POSTGRES_URL = " pooler ";
  assert.equal(databaseUrl(env), "pooler");
  env.DATABASE_URL = "existing";
  assert.equal(databaseUrl(env), "existing");
  env.SUPABASE_DB_URL = "primary";
  assert.equal(databaseUrl(env), "primary");
  env.SUPABASE_DB_URL = " ";
  assert.equal(databaseUrl(env), "existing");
});

test("A Marketplace database disables the local payment simulator", () => {
  const saved = process.env;
  try {
    process.env = { AKIBA_SIMULATOR: "1" };
    assert.equal(paymentMode(), "local");
    process.env.POSTGRES_URL = "postgres://localhost/db";
    assert.equal(paymentMode(), "disabled");
  } finally {
    process.env = saved;
  }
});

test("Pooler URL is matched to the project and cannot override TLS", () => {
  const env = {
    POSTGRES_URL:
      "postgres://postgres.example:fake@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require&ssl=false&application_name=akiba",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  };
  const { connectionString, ssl } = postgresOptions(env);
  assert.equal(ssl.rejectUnauthorized, true);
  assert.equal(new URL(connectionString).search, "?application_name=akiba");
  env.NEXT_PUBLIC_SUPABASE_URL = "https://different.supabase.co";
  assert.throws(() => postgresOptions(env), /different projects/);
  assert.throws(
    () => postgresOptions({ POSTGRES_URL: "invalid" }),
    /PostgreSQL/,
  );
});

test("Public helpers use only the publishable key with no shared server session", async () => {
  const saved = process.env;
  try {
    process.env = {
      ...saved,
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    };
    const instance = server();
    assert.notEqual(instance, server());
    for (const client of [instance, browser()]) {
      assert.equal((await client.auth.getSession()).data.session, null);
      const url = client.storage.from("test").getPublicUrl("a").data.publicUrl;
      assert.equal(new URL(url).origin, process.env.NEXT_PUBLIC_SUPABASE_URL);
    }
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_invalid";
    assert.throws(browser, /publishable key/);
    assert.throws(server, /publishable key/);
  } finally {
    process.env = saved;
  }
});
