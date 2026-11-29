import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit reads this for `generate` / `migrate` / `studio`.
 * Migrations are versioned SQL files in ./drizzle — they are committed and
 * reviewed like any other code, and applied in order.
 */
export default defineConfig({
  schema: "./src/shared/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  verbose: true,
  strict: true,
});
