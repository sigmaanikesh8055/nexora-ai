import "dotenv/config";
import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
// No deployment, account provisioning, plan changes, billing changes, schema pushes, or data seeding.
const problems = [];
let url;
try {
  url = new URL(process.env.DATABASE_URL || "");
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw Error();
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    problems.push(
      "A Netlify Function cannot reach this sandbox’s loopback PostgreSQL. Configure an owner-controlled hosted DATABASE_URL.",
    );
  if (
    ["disable", "no-verify"].includes(url.searchParams.get("sslmode") || "") ||
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
  )
    problems.push(
      "Use a provider-approved TLS connection; do not disable certificate checks.",
    );
} catch {
  problems.push("A valid hosted PostgreSQL DATABASE_URL is required.");
}
const origin = process.env.SITE_URL || process.env.URL;
try {
  const u = new URL(origin || "");
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error();
} catch {
  problems.push(
    "Set SITE_URL to your HTTPS production origin, or run in a linked Netlify build with URL configured.",
  );
}
if (
  process.argv.includes("--local-deploy") &&
  (!process.env.NETLIFY_AUTH_TOKEN || !process.env.NETLIFY_SITE_ID)
)
  problems.push(
    "An authorized NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID are required for noninteractive production deployment.",
  );
if (problems.length) {
  console.error(
    "Deployment prerequisites not met:\n" +
      problems.map((x) => "• " + x).join("\n"),
  );
  process.exit(1);
}
const pool = new Pool({
  connectionString: url.toString(),
  max: 1,
  connectionTimeoutMillis: 8000,
});
let client;
try {
  client = await pool.connect();
  // Check TLS on our own socket. Poolers such as Neon's proxy terminate TLS before
  // PostgreSQL, so pg_stat_ssl reports false even though the connection is encrypted.
  const clientTls = client.connection?.stream?.encrypted === true;
  const db = drizzle(client);
  const r = await db.execute(
    sql`select (select rolsuper or rolbypassrls or rolcreatedb or rolcreaterole from pg_roles where rolname=current_user) as privileged, (select ssl from pg_stat_ssl where pid=pg_backend_pid()) as tls, to_regclass('public.users') is not null and to_regclass('public.profiles') is not null and to_regclass('public.sessions') is not null and to_regclass('public.business_command_receipts') is not null and to_regclass('public.sale_credits') is not null and to_regclass('public.intelligence_responses') is not null as ready`,
  );
  if (!clientTls && r.rows[0].tls !== true)
    throw Error("Use a TLS-protected hosted PostgreSQL connection.");
  // Temporarily a warning rather than a failure. Replace DATABASE_URL with a
  // restricted application role (see scripts/create-app-role.sql) before launch.
  if (r.rows[0].privileged)
    console.warn(
      "WARNING: DATABASE_URL uses a privileged database role (superuser, RLS bypass, or able to create databases/roles). " +
        "Switch the application to a restricted role before launch; see scripts/create-app-role.sql.",
    );
  if (!r.rows[0].ready)
    throw Error(
      "Apply the Nexora schema using a migration identity before deployment.",
    );
  const expected = JSON.parse(
    await readFile(
      new URL("../src/lib/schema-contract.json", import.meta.url),
      "utf8",
    ),
  );
  const cols = (
    await db.execute(
      sql`select table_name,column_name from information_schema.columns where table_schema='public'`,
    )
  ).rows;
  const present = new Set(cols.map((c) => c.table_name + "." + c.column_name));
  for (const [table, columns] of Object.entries(expected)) {
    if (columns.some((v) => !present.has(table + "." + v)))
      throw Error(
        "Apply the Nexora schema using a migration identity before deployment.",
      );
  }
  console.log(
    "Hosted database and production origin checks passed. Confirm Free-plan limits and site visibility in the owning Netlify account.",
  );
} catch (e) {
  console.error(
    ["Use a restricted", "Use a TLS-protected", "Apply the Nexora"].some((v) =>
      e.message.startsWith(v),
    )
      ? e.message
      : "Could not verify the hosted database. Check connectivity, TLS, permissions, and schema.",
  );
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
