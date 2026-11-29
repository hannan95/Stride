import { z } from "zod";

/**
 * Shared / env
 * ------------
 * One place where the server reads configuration. Nothing else in the codebase
 * touches `process.env` directly for server values, so a missing variable fails
 * loudly at boot instead of producing `undefined` deep inside a query.
 *
 * This file is server-only. Client code that needs a public value reads the
 * `NEXT_PUBLIC_*` variable through `shared/site.ts` instead.
 */

/** Treat empty strings in `.env` the same as an unset variable. */
const blankToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(blankToUndefined, z.string().min(1).optional());

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // --- Database -------------------------------------------------------------
  DATABASE_URL: z
    .string()
    .min(1)
    .refine(
      (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
      "DATABASE_URL must be a postgres:// or postgresql:// connection string",
    ),

  // --- Auth -----------------------------------------------------------------
  // 32+ random bytes; generate with `openssl rand -base64 32`.
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.url(),

  // --- Payments (Stripe test mode) -----------------------------------------
  // Optional: checkout creates the order either way and simply skips the
  // redirect to Stripe when no key is configured.
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,

  // --- Delivery -------------------------------------------------------------
  // CDN base in front of object storage. Empty locally so `/public/images` wins.
  NEXT_PUBLIC_MEDIA_BASE_URL: optionalString,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

function loadServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `Invalid server environment. Copy .env.example to .env and fill it in.\n${details}`,
    );
  }

  return parsed.data;
}

export const serverEnv: ServerEnv = loadServerEnv();

/** True when Stripe is configured well enough to start a checkout session. */
export const stripeEnabled =
  serverEnv.STRIPE_SECRET_KEY !== undefined && serverEnv.STRIPE_WEBHOOK_SECRET !== undefined;
