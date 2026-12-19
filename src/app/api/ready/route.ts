import { sql } from "drizzle-orm";
import { db } from "@/db";
import contract from "@/lib/schema-contract.json";
export const dynamic = "force-dynamic";
// An operational schema check, not an assertion about email, AI or external services.
// Return only a boolean; never expose credentials, user records or database diagnostics.
let checked: { ready: boolean; expires: number } | undefined;
export async function GET() {
  let ready = false;
  try {
    if (checked && checked.expires > Date.now()) ready = checked.ready;
    else {
      const result = await db.execute(
        sql`select table_name,column_name from information_schema.columns where table_schema='public'`,
      );
      const columns = new Set(
        result.rows.map((r) => r.table_name + "." + r.column_name),
      );
      ready = Object.entries(contract).every(([table, keys]) =>
        keys.every((k) => columns.has(table + "." + k)),
      );
      checked = { ready, expires: Date.now() + 5000 };
    }
  } catch {
    ready = false;
  }
  return Response.json(
    { ready },
    {
      status: ready ? 200 : 503,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
