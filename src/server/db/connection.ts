import postgres from "postgres";

/** Supabase requires TLS. A local Postgres usually has none. */
function sslFor(url: string) {
  const { hostname } = new URL(url);
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ? false : ("require" as const);
}

/**
 * Connection for normal requests, as the restricted app role.
 * Prepared statements are off because Supabase's transaction pooler does not support them.
 */
export function connectApp(url: string, max = 5) {
  return postgres(url, { max, prepare: false, ssl: sslFor(url) });
}

/** Connection as the database owner, for migrations and creating orgs. */
export function connectAdmin(url: string) {
  return postgres(url, { max: 1, prepare: false, ssl: sslFor(url), onnotice: () => {} });
}
