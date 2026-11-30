import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { getCurrentSession } from "@/modules/auth";
import { products, productVariants } from "@/modules/catalog";
import { db } from "@/shared/db";
import { cartItems, carts } from "./schema";
import type { CartLine, CartView } from "./types";

/**
 * Module / cart — read side
 * -------------------------
 * A cart is identified by an httpOnly cookie holding its UUID. Prices are never
 * read from the cart row: they are joined from the catalog at read time, so the
 * bag always shows today's price and today's stock.
 *
 * Reading cookies makes this dynamic data, so pages that call it must sit inside
 * a <Suspense> boundary (Cache Components rule).
 */

export const CART_COOKIE = "stride_cart_id";
export const CART_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Free shipping from $100, otherwise a flat $8. Computed, never stored. */
export const FREE_SHIPPING_THRESHOLD_CENTS = 10_000;
export const FLAT_SHIPPING_CENTS = 800;

/**
 * The one shipping rule in the app.
 *
 * Checkout calls this rather than repeating the numbers: the bag total and the
 * order total are then guaranteed to agree, which is the only way a shopper is
 * never charged a shipping fee the cart never showed.
 */
export function shippingCentsFor(subtotalCents: number): number {
  if (subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS) return 0;
  return FLAT_SHIPPING_CENTS;
}

const uuidSchema = z.uuid();

export function emptyCart(): CartView {
  return { id: null, lines: [], itemCount: 0, subtotalCents: 0, shippingCents: 0, totalCents: 0 };
}

export async function readCartId(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(CART_COOKIE)?.value;
  if (!raw) return null;

  // A hand-edited or stale cookie must never reach Postgres as a uuid cast.
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function getCartView(): Promise<CartView> {
  const cartId = await readCartId();

  if (cartId) {
    const loaded = await loadCart(cartId);
    if (loaded) return loaded;
  }

  /**
   * No usable cart cookie: a brand-new browser, or the cookie sign-out cleared.
   *
   * The bag itself is not gone — a signed-in shopper's cart still sits in the
   * database under their user id, so read it from there rather than greeting
   * them with an empty bag after signing back in. Writing the cookie back is a
   * Server Action's job (`syncCartForSession` in ./actions.ts), because a page
   * render may not set cookies.
   */
  const session = await getCurrentSession();
  if (!session) return emptyCart();

  const [owned] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.userId, session.user.id))
    .orderBy(desc(carts.updatedAt))
    .limit(1);

  if (!owned) return emptyCart();

  return (await loadCart(owned.id)) ?? emptyCart();
}

/** Units in the bag — for the header badge. */
export async function getCartItemCount(): Promise<number> {
  const cart = await getCartView();
  return cart.itemCount;
}

export async function loadCart(cartId: string): Promise<CartView | null> {
  const [cart] = await db.select().from(carts).where(eq(carts.id, cartId)).limit(1);
  if (!cart) return null;

  const rows = await db
    .select({
      itemId: cartItems.id,
      variantId: cartItems.variantId,
      quantity: cartItems.quantity,
      size: productVariants.size,
      sku: productVariants.sku,
      stock: productVariants.stock,
      priceCents: products.priceCents,
      productSlug: products.slug,
      productName: products.name,
      imageKey: products.imageKey,
    })
    .from(cartItems)
    .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(cartItems.createdAt);

  const lines: CartLine[] = rows.map((row) => ({
    itemId: row.itemId,
    variantId: row.variantId,
    quantity: row.quantity,
    stock: row.stock,
    size: Number.isInteger(row.size) ? String(row.size) : row.size.toFixed(1),
    sku: row.sku,
    productSlug: row.productSlug,
    productName: row.productName,
    imageKey: row.imageKey,
    unitPriceCents: row.priceCents,
    lineTotalCents: row.priceCents * row.quantity,
  }));

  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const shippingCents = shippingCentsFor(subtotalCents);

  return {
    id: cartId,
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}
