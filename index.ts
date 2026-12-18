import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    max: Math.max(
      1,
      Math.min(
        20,
        Number.parseInt(
          process.env.DB_POOL_MAX ||
            (process.env.NETLIFY === "true" ? "2" : "8"),
          10,
        ) || 2,
      ),
    ),
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 20000,
    allowExitOnIdle: true,
    application_name: "nexora-workspace",
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
