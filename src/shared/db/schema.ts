/**
 * Shared / db — schema aggregation
 * --------------------------------
 * Drizzle Kit needs a single file to read, while each module owns its own
 * tables. This file is the seam: the only place allowed to import every
 * module's `schema.ts` directly.
 *
 * It is a deliberate, documented exception to the "modules expose index.ts"
 * rule. Nothing queries through this file — application code imports the table
 * it needs from the module that owns it.
 */

export * from "@/modules/auth/schema";
export * from "@/modules/catalog/schema";
export * from "@/modules/cart/schema";
export * from "@/modules/orders/schema";
export * from "@/modules/payments/schema";
export * from "@/modules/email/schema";
