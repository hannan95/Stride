"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { getCurrentSession } from "@/modules/auth";
import { productVariants } from "@/modules/catalog";
import { db } from "@/shared/db";
import { logger } from "@/shared/logging";
import { cartItems, carts } from "./schema";
import { CART_COOKIE, CART_MAX_AGE_SECONDS, readCartId } from "./queries";
import type { ActionResult } from "./types";

/**
 * Module / cart — write side
 * --------------------------
 * Every mutation arrives as a FormData from a `<form action={...}>`, so the cart
 * works without JavaScript and needs no client-side state. Inputs are parsed by
 * Zod and quantities are clamped against real stock before anything is written.
 *
 * Stock is *not* reserved here — the cart is a wish list. The reservation
 * happens once, inside the checkout transaction.
 */

const addSchema = z.object({
  variantId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(10).default(1),
});

const quantitySchema = z.object({
  itemId: z.uuid(),
  quantity: z.coerce.number().int().min(0).max(10),
});

const removeSchema = z.object({
  itemId: z.uuid(),
});

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function refresh() {
  revalidatePath("/cart");
  revalidatePath("/", "layout");
}

/**
 * Fold one cart into another, then delete the emptied one.
 *
 * A shopper can end up holding two bags: the one they filled before signing in
 * (cookie only) and the one their account already had. Both are theirs, so
 * neither may be thrown away — the guest rows are added onto the account cart,
 * summing quantities for sizes that appear in both.
 */
async function mergeCartInto(targetCartId: string, sourceCartId: string): Promise<void> {
  const sourceItems = await db
    .select({ variantId: cartItems.variantId, quantity: cartItems.quantity })
    .from(cartItems)
    .where(eq(cartItems.cartId, sourceCartId));

  for (const item of sourceItems) {
    await db
      .insert(cartItems)
      .values({ cartId: targetCartId, variantId: item.variantId, quantity: item.quantity })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.variantId],
        set: {
          quantity: sql`${cartItems.quantity} + ${item.quantity}`,
          updatedAt: new Date(),
        },
      });
  }

  // The source cart's items cascade away with it.
  await db.delete(carts).where(eq(carts.id, sourceCartId));
}

/**
 * Find the cart for this request, creating one if needed.
 *
 * Guests get a cookie. Signed-in shoppers get their user id stamped on the
 * cart, so the same bag follows them across devices once they log in (a guest
 * cart picked up before signing in is claimed, or merged into the account's).
 *
 * A cart that already belongs to a *different* account is never taken over: on a
 * shared browser a stale cookie would otherwise hand the previous shopper's bag
 * to whoever signs in next.
 */
async function getOrCreateCartId(): Promise<string> {
  const store = await cookies();
  const session = await getCurrentSession();
  const userId = session?.user.id ?? null;

  const existingId = await readCartId();
  if (existingId) {
    const [existing] = await db.select().from(carts).where(eq(carts.id, existingId)).limit(1);

    if (existing) {
      // Already this shopper's bag (or a guest browsing their own).
      if (!userId || existing.userId === userId) return existing.id;

      // An unclaimed guest bag is picked up by whoever signs in.
      if (existing.userId === null) {
        const [owned] = await db
          .select({ id: carts.id })
          .from(carts)
          .where(and(eq(carts.userId, userId), ne(carts.id, existing.id)))
          .limit(1);

        if (!owned) {
          await db
            .update(carts)
            .set({ userId, updatedAt: new Date() })
            .where(eq(carts.id, existing.id));
          return existing.id;
        }

        await mergeCartInto(owned.id, existing.id);
        store.set(CART_COOKIE, owned.id, cookieOptions());
        return owned.id;
      }
    }
    // No such cart any more, or it belongs to someone else — fall through to
    // this shopper's own cart instead of reusing it.
  }

  if (userId) {
    const [owned] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (owned) {
      store.set(CART_COOKIE, owned.id, cookieOptions());
      return owned.id;
    }
  }

  const [created] = await db.insert(carts).values({ userId }).returning({ id: carts.id });
  if (!created) throw new Error("Could not create cart");

  store.set(CART_COOKIE, created.id, cookieOptions());
  return created.id;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CART_MAX_AGE_SECONDS,
  };
}

export async function addToCart(formData: FormData): Promise<ActionResult> {
  const parsed = addSchema.safeParse({
    variantId: formData.get("variantId"),
    quantity: formData.get("quantity") ?? 1,
  });

  if (!parsed.success) return fail("That selection isn't valid.");

  const { variantId, quantity } = parsed.data;

  const [variant] = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.id, variantId))
    .limit(1);

  if (!variant) return fail("That size no longer exists.");
  if (variant.stock <= 0) return fail("That size is sold out.");

  const cartId = await getOrCreateCartId();

  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)))
    .limit(1);

  const nextQuantity = (existing?.quantity ?? 0) + quantity;

  if (nextQuantity > variant.stock) {
    return fail(
      variant.stock === 1
        ? "Only 1 left in that size."
        : `Only ${variant.stock} left in that size.`,
    );
  }

  if (existing) {
    await db
      .update(cartItems)
      .set({ quantity: nextQuantity, updatedAt: new Date() })
      .where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({ cartId, variantId, quantity });
  }

  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
  refresh();

  return { ok: true };
}

export async function updateCartItemQuantity(formData: FormData): Promise<ActionResult> {
  const parsed = quantitySchema.safeParse({
    itemId: formData.get("itemId"),
    quantity: formData.get("quantity"),
  });

  if (!parsed.success) return fail("That quantity isn't valid.");

  const cartId = await readCartId();
  if (!cartId) return fail("Your bag is empty.");

  const { itemId, quantity } = parsed.data;

  // Scope the lookup to this cart: an item id from another cart must not be
  // writable just because it was posted.
  const [item] = await db
    .select({ id: cartItems.id, variantId: cartItems.variantId })
    .from(cartItems)
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
    .limit(1);

  if (!item) return fail("That item is no longer in your bag.");

  if (quantity === 0) {
    await db.delete(cartItems).where(eq(cartItems.id, item.id));
    refresh();
    return { ok: true };
  }

  const [variant] = await db
    .select({ stock: productVariants.stock })
    .from(productVariants)
    .where(eq(productVariants.id, item.variantId))
    .limit(1);

  if (!variant) return fail("That size no longer exists.");
  if (quantity > variant.stock) return fail(`Only ${variant.stock} left in that size.`);

  await db
    .update(cartItems)
    .set({ quantity, updatedAt: new Date() })
    .where(eq(cartItems.id, item.id));

  refresh();
  return { ok: true };
}

/**
 * Plain <form> wrappers.
 *
 * `<form action={fn}>` requires a handler that resolves to void, but the cart
 * page also needs the failures to be visible somewhere. So the result-returning
 * actions above stay available for `useActionState`, and these thin wrappers
 * exist for progressive-enhancement forms: they log what went wrong server-side
 * instead of silently doing nothing.
 */
export async function stepCartQuantity(formData: FormData): Promise<void> {
  const result = await updateCartItemQuantity(formData);
  if (!result.ok) {
    logger.warn("cart.quantity_change_failed", { error: result.error });
  }
}

export async function removeCartItemAction(formData: FormData): Promise<void> {
  const result = await removeCartItem(formData);
  if (!result.ok) {
    logger.warn("cart.remove_failed", { error: result.error });
  }
}

/**
 * Drop the cart cookie. Signing out ends the browser's claim on the bag; the
 * account cart stays in the database and is found again by user id on the next
 * sign-in, so the shopper does not lose it.
 */
export async function clearCartCookie(): Promise<void> {
  const store = await cookies();
  store.delete(CART_COOKIE);
}

/**
 * Re-attach this browser to the signed-in account's bag.
 *
 * Called immediately after a successful sign-in or sign-up. It has to be a
 * Server Action: the cart is found by a cookie, and Next only allows a cookie to
 * be set from an action or a route handler — not while rendering a page. Without
 * this step the cart *looks* empty after signing back in until the next add to
 * bag, even though the rows are still in Postgres.
 *
 * Three cases, all handled by `getOrCreateCartId`:
 *  - a guest bag filled before signing in is claimed by the account (or merged
 *    into the account's existing bag, quantities summed);
 *  - an account that already has a bag gets that bag back;
 *  - a brand-new account gets a fresh, empty bag.
 */
export async function syncCartForSession(): Promise<void> {
  const session = await getCurrentSession();
  if (!session) return;

  await getOrCreateCartId();
  refresh();
}

export async function removeCartItem(formData: FormData): Promise<ActionResult> {
  const parsed = removeSchema.safeParse({ itemId: formData.get("itemId") });
  if (!parsed.success) return fail("That item isn't valid.");

  const cartId = await readCartId();
  if (!cartId) return fail("Your bag is empty.");

  await db
    .delete(cartItems)
    .where(and(eq(cartItems.id, parsed.data.itemId), eq(cartItems.cartId, cartId)));

  refresh();
  return { ok: true };
}
