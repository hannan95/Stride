import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { serverEnv } from "@/shared/env";
import * as schema from "./schema";

/**
 * Shared / db — client
 * --------------------
 * One connection pool per process, reused across hot reloads in development.
 * Without the `globalThis` cache, every edit would open a new pool and Postgres
 * would eventually refuse the connections.
 *
 * `postgres` (postgres.js) is the driver: it speaks the real wire protocol, so
 * Drizzle gets prepared statements and real transactions.
 */

type Sql = ReturnType<typeof postgres>;

export type Database = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __strideSql?: Sql;
  __strideDb?: Database;
};

const sql: Sql =
  globalForDb.__strideSql ??
  postgres(serverEnv.DATABASE_URL, {
    // Serverless instances are short-lived and numerous; Neon's pooler does the
    // real pooling, so each instance only needs a couple of connections.
    max: serverEnv.NODE_ENV === "production" ? 3 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
    /**
     * Required for Neon (and any PgBouncer-style pooler).
     *
     * A pooled endpoint runs in transaction mode: a server-side prepared
     * statement belongs to one backend, but the pooler may send the next query
     * to a different one — and Postgres answers with
     * "prepared statement \"s1\" already exists". Disabling prepared statements
     * costs a parse per query and is the only thing that works through a pooler.
     */
    prepare: false,
    // Extra round-trip that only matters if you use Postgres array/type metadata.
    fetch_types: false,
    // Keeps noisy driver notices out of the console during migrations/seeds.
    onnotice: () => {},
  });

export const db: Database = globalForDb.__strideDb ?? drizzle(sql, { schema });

/** Runs `fn` inside a single transaction — the unit of work for checkout. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

if (serverEnv.NODE_ENV !== "production") {
  globalForDb.__strideSql = sql;
  globalForDb.__strideDb = db;
}

export { sql };
