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

/**
 * Trim whitespace and strip one layer of matching quotes.
 *
 * A `.env` file is parsed by dotenv, which removes surrounding quotes itself.
 * Hosting dashboards do not: a value pasted straight from `.env.example`
 * arrives as `"postgresql://..."` — literal quote characters included — and then
 * fails validation with a message that reads like the variable is malformed or
 * missing. Normalising here means the same value works locally and on Vercel.
 */
const normaliseString = (value: string): string => {
  const trimmed = value.trim();
  const quote = trimmed.charAt(0);
  const isQuoted =
    (quote === '"' || quote === "'") && trimmed.length > 1 && trimmed.endsWith(quote);

  return isQuoted ? trimmed.slice(1, -1).trim() : trimmed;
};

const normaliseEnvObject = (raw: unknown): unknown => {
  if (typeof raw !== "object" || raw === null) return raw;

  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      typeof value === "string" ? normaliseString(value) : value,
    ]),
  );
};

/**
 * A bare origin: scheme + host, optional port. No path, no trailing slash.
 *
 * Not cosmetic. Better Auth compares the browser's `Origin` header against these
 * strings character by character, so the value a person is most likely to paste
 * — the one in the address bar, `https://stride.vercel.app/` — matches nothing
 * and every sign-in fails with "Invalid origin". Stripping the slash here means
 * both spellings work instead of silently breaking authentication in production.
 */
const originSchema = z
  .url("must be a URL such as https://stride.example.com")
  .transform((value) => value.replace(/\/+$/, ""))
  .refine((value) => {
    try {
      return new URL(value).origin === value;
    } catch {
      return false;
    }
  }, "must be a bare origin: no path, query string or trailing slash");

const optionalString = z.preprocess(blankToUndefined, z.string().min(1).optional());

const envShape = z.object({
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
  BETTER_AUTH_URL: originSchema,
  // The public origin, duplicated from NEXT_PUBLIC_APP_URL so server code never
  // has to read `process.env` directly for a value it needs to trust.
  NEXT_PUBLIC_APP_URL: z.preprocess(blankToUndefined, originSchema.optional()),

  // --- Deployment -----------------------------------------------------------
  // Injected by Vercel: bare hostnames, no scheme. Trusting them lets sign-in
  // work on the preview URL and on a custom domain without editing
  // BETTER_AUTH_URL; a request cannot forge them because Vercel sets them at
  // build time, not the browser.
  VERCEL_URL: optionalString,
  VERCEL_PROJECT_PRODUCTION_URL: optionalString,

  // --- Admin ----------------------------------------------------------------
  // Comma-separated emails allowed into /admin. Empty means nobody is an admin,
  // which is the safe default — the panel is never open by accident. The account
  // also has to have a verified email (see isAdminAccount in modules/auth).
  ADMIN_EMAILS: optionalString,

  // --- Email ----------------------------------------------------------------
  // Delivers verification links. Optional: without a key the link is written to
  // the server log instead of being emailed, and nothing else changes.
  RESEND_API_KEY: optionalString,
  // Verified sender, e.g. "STRIDE <hello@yourdomain.com>". Without it Resend's
  // sandbox sender is used, which only delivers to the account owner.
  EMAIL_FROM: optionalString,
  // Vercel sends this as `Authorization: Bearer <value>` on cron invocations.
  // Optional locally: without it the cron route only runs outside production.
  CRON_SECRET: optionalString,

  // --- Payments (Stripe test mode) -----------------------------------------
  // Optional: checkout creates the order either way and simply skips the
  // redirect to Stripe when no key is configured.
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,

  // --- Delivery -------------------------------------------------------------
  // CDN base in front of object storage. Empty locally so `/public/images` wins.
  NEXT_PUBLIC_MEDIA_BASE_URL: optionalString,
});

const serverEnvSchema = z.preprocess(normaliseEnvObject, envShape);

export type ServerEnv = z.infer<typeof envShape>;

function loadServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");

    /**
     * Presence-only report of the variables this build cannot see.
     * Names and set/empty state — never values, so this is safe in a build log.
     */
    const watched = ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"];
    const presence = watched
      .map((key) => `  - ${key}: ${process.env[key] === undefined ? "NOT SET" : "set"}`)
      .join("\n");

    const host = process.env.VERCEL
      ? `Vercel (${process.env.VERCEL_ENV ?? "environment unknown"})`
      : "local machine";

    throw new Error(
      [
        `Invalid server environment. Running on: ${host}.`,
        "Locally, copy .env.example to .env and fill it in.",
        "On Vercel: Project → Settings → Environment Variables, add each variable to the",
        "Production environment, then redeploy the LATEST commit — values are not",
        "available to deployments that were already built.",
        "Problems found:",
        details,
        "Raw presence in this process:",
        presence,
      ].join("\n"),
    );
  }

  return parsed.data;
}

export const serverEnv: ServerEnv = loadServerEnv();

/**
 * Origins Vercel assigned to this deployment (preview URL, production domain),
 * normalised to `https://host` so they can be trusted next to the configured
 * origin. Empty everywhere else, including local development.
 */
export const deploymentOrigins: string[] = [
  serverEnv.VERCEL_URL,
  serverEnv.VERCEL_PROJECT_PRODUCTION_URL,
]
  .filter((host): host is string => typeof host === "string" && host.length > 0)
  .map((host) => `https://${host.replace(/\/+$/, "")}`);

/**
 * True when Stripe can start a checkout session.
 *
 * Only the secret key is required: the webhook signing secret is a separate
 * value pasted in later, and its absence must not stop an order being placed.
 * A shop with the key but no webhook simply leaves orders awaiting payment.
 */
export const stripeEnabled = serverEnv.STRIPE_SECRET_KEY !== undefined;
