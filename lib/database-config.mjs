import tls from "node:tls";
import { supabaseRoot } from "./supabase-ca.mjs";

// Server only. Vercel's Supabase integration sets POSTGRES_URL.
export function databaseUrl(env = process.env) {
  return (
    env.SUPABASE_DB_URL?.trim() ||
    env.DATABASE_URL?.trim() ||
    env.POSTGRES_URL?.trim() ||
    ""
  );
}

// Local development can use SQLite. Hosted deployments need PostgreSQL.
export function databaseConfigured(env = process.env) {
  return !env.VERCEL || !!databaseUrl(env);
}

export function postgresOptions(env = process.env) {
  const value = databaseUrl(env);
  if (!URL.canParse(value)) throw Error("Missing or invalid PostgreSQL URL");
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname)
    throw Error("Expected a PostgreSQL connection string");

  // pg accepts a second host in the query string. Verify and connect to the same host.
  if (url.searchParams.has("host"))
    throw Error(
      "Specify the database host only in the PostgreSQL URL authority",
    );

  // Detect an accidentally mixed preview/production project on Supabase hosts.
  const publicRef = env.NEXT_PUBLIC_SUPABASE_URL?.trim().match(
    /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/,
  )?.[1];
  const host = url.hostname.toLowerCase();
  const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
  const dbRef = pooler
    ? url.username.split(".").at(-1)
    : host.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
  if (dbRef && publicRef && dbRef !== publicRef)
    throw Error("Supabase API and database refer to different projects");

  // Preserve default CAs for publicly signed poolers. Never change the global
  // trust store or silently replace a CA explicitly supplied by the operator.
  let ca = env.SUPABASE_CA_CERT?.trim().replaceAll("\\n", "\n") || undefined;
  if (!ca && (pooler || dbRef))
    ca = [
      ...(tls.getCACertificates?.("default") ?? tls.rootCertificates),
      supabaseRoot,
    ];

  // pg parses these options after the ssl object. Do not allow the URI to
  // disable certificate checks, including on a copied pooler URL.
  for (const key of [
    "ssl",
    "sslmode",
    "sslcert",
    "sslkey",
    "sslrootcert",
    "sslnegotiation",
  ])
    url.searchParams.delete(key);
  return {
    connectionString: url.href,
    ssl: {
      rejectUnauthorized: true,
      ca,
    },
    connectionTimeoutMillis: 10000,
  };
}
