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

  // Detect an accidentally mixed preview/production project on Supabase hosts.
  const publicRef = env.NEXT_PUBLIC_SUPABASE_URL?.trim().match(
    /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/,
  )?.[1];
  const dbRef = url.hostname.endsWith(".pooler.supabase.com")
    ? url.username.split(".").at(-1)
    : url.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
  if (dbRef && publicRef && dbRef !== publicRef)
    throw Error("Supabase API and database refer to different projects");

  // pg parses these options after the ssl object. Do not allow the URI to
  // disable certificate checks, including on a copied pooler URL.
  for (const key of ["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert"])
    url.searchParams.delete(key);
  return {
    connectionString: url.href,
    ssl: {
      rejectUnauthorized: true,
      ca: env.SUPABASE_CA_CERT?.replaceAll("\\n", "\n"),
    },
    connectionTimeoutMillis: 10000,
  };
}
