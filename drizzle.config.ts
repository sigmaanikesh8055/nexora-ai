import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { defineConfig } from "drizzle-kit";
const url = process.env.DATABASE_URL;
if (!url)
  throw new Error("Set DATABASE_URL before applying the database schema.");
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: { url },
});
