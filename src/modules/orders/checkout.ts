import { randomBytes } from "node:crypto";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { cartItems, carts, shippingCentsFor } from "@/modules/cart";
import { products, productVariants } from "@/modules/catalog";
import { db } from "@/shared/db";
import { describeError, LogEvents, logger } from "@/shared/logging";
import { formatSize } from "@/shared/site";
import { orderItems, orders, type Order, type OrderItem } from "./schema";

/**
 * Module / orders — checkout
 * --------------------------
 * Turning a bag into an order. This is the one place in the app where several
 * tables must change together, so it all happens inside a single transaction:
 *
 *   1. read the bag,
 *   2. `SELECT … FOR UPDATE` the variant rows it points at, in a fixed order,
 *   3. re-check stock and re-read the price (never trust the browser),
 *   4. insert the order and its item snapshots,
 *   5. decrement stock,
 *   6. empty the bag.
 *
 * If any step fails the transaction rolls back and nothing moved — no reserve
 * without an order, no order without stock. Two shoppers racing for the last
 * pair in a size serialise on step 2: the second one sees the reduced stock and
 * is told it sold out, instead of both orders being accepted.
 *
 * Stock is *reserved* here, not sold: the order is `pending_payment`. It is
 * released again by `cancelOrderAndRestock` when the payment fails or the
 * Stripe session expires.
 */

export interface CheckoutAddress {
  email: string;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  postalCode: string;
  country: string;
}

export interface PlaceOrderInput {
  cartId: string;
  userId: string | null;
  address: CheckoutAddress;
}

export type PlaceOrderResult =
  | { ok: true; order: Order; items: OrderItem[] }
  | { ok: false; error: string };

/** No I, O, 0 or 1 — these get read aloud and typed back in by hand. */
const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newReference(): string {
  const bytes = randomBytes(6);
  let body = "";

  for (const byte of bytes) {
    body += REFERENCE_ALPHABET.charAt(byte % REFERENCE_ALPHABET.length);
  }

  return `STR-${body}`;
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  try {
    return await db.transaction(async (tx): Promise<PlaceOrderResult> => {
      const bagRows = await tx
        .select({ variantId: cartItems.variantId, quantity: cartItems.quantity })
        .from(cartItems)
        .where(eq(cartItems.cartId, input.cartId));

      if (bagRows.length === 0) return { ok: false, error: "Your bag is empty." };

      const variantIds = bagRows.map((row) => row.variantId);

      /**
       * Row locks, ordered by id. The order matters: two checkouts touching the
       * same two sizes must ask for their locks in the same sequence, otherwise
       * each holds one and waits for the other — a deadlock Postgres would
       * resolve by killing one of the transactions.
       */
      const lockedVariants = await tx
        .select({
          id: productVariants.id,
          stock: productVariants.stock,
          size: productVariants.size,
          productId: productVariants.productId,
        })
        .from(productVariants)
        .where(inArray(productVariants.id, variantIds))
        .orderBy(asc(productVariants.id))
        .for("update");

      const variantById = new Map(lockedVariants.map((variant) => [variant.id, variant]));

      const productIds = Array.from(new Set(lockedVariants.map((variant) => variant.productId)));
      const productRows =
        productIds.length === 0
          ? []
          : await tx
              .select({
                id: products.id,
                slug: products.slug,
                name: products.name,
                imageKey: products.imageKey,
                priceCents: products.priceCents,
              })
              .from(products)
              .where(inArray(products.id, productIds));

      const productById = new Map(productRows.map((product) => [product.id, product]));

      const lines: {
        variantId: string;
        productSlug: string;
        productName: string;
        imageKey: string;
        size: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }[] = [];

      for (const row of bagRows) {
        const variant = variantById.get(row.variantId);
        if (!variant) return { ok: false, error: "A size in your bag is no longer sold." };

        const product = productById.get(variant.productId);
        if (!product) return { ok: false, error: "A shoe in your bag is no longer available." };

        if (row.quantity < 1) continue;

        if (row.quantity > variant.stock) {
          const size = formatSize(variant.size);
          return {
            ok: false,
            error:
              variant.stock === 0
                ? `${product.name} in size ${size} just sold out. Remove it from your bag to continue.`
                : `Only ${variant.stock} left of ${product.name} in size ${size}. Lower the quantity to continue.`,
          };
        }

        lines.push({
          variantId: variant.id,
          productSlug: product.slug,
          productName: product.name,
          imageKey: product.imageKey,
          size: formatSize(variant.size),
          unitPriceCents: product.priceCents,
          quantity: row.quantity,
          lineTotalCents: product.priceCents * row.quantity,
        });
      }

      if (lines.length === 0) return { ok: false, error: "Your bag is empty." };

      const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
      const shippingCents = shippingCentsFor(subtotalCents);
      const totalCents = subtotalCents + shippingCents;

      /**
       * The reference is the order's public name (STR-8F2K9A). It is random and
       * retried on collision rather than derived from a sequence, because a
       * sequence would leak how many orders the shop has taken.
       */
      let order: Order | undefined;

      for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
        const [created] = await tx
          .insert(orders)
          .values({
            reference: newReference(),
            userId: input.userId,
            email: input.address.email,
            status: "pending_payment",
            subtotalCents,
            shippingCents,
            totalCents,
            currency: "usd",
            shippingName: input.address.name,
            shippingLine1: input.address.line1,
            shippingLine2: input.address.line2,
            shippingCity: input.address.city,
            shippingPostalCode: input.address.postalCode,
            shippingCountry: input.address.country,
          })
          .onConflictDoNothing({ target: orders.reference })
          .returning();

        order = created;
      }

      if (!order) throw new Error("Could not allocate an order reference");
      const placedOrder = order;

      for (const line of lines) {
        const decremented = await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} - ${line.quantity}` })
          // `stock >= quantity` is the last line of defence. The rows are locked
          // above, so this can only fail if something outside this transaction
          // changed stock without taking the lock — a bug worth rolling back for
          // rather than selling stock that does not exist.
          .where(
            and(
              eq(productVariants.id, line.variantId),
              gte(productVariants.stock, line.quantity),
            ),
          )
          .returning({ id: productVariants.id });

        if (decremented.length === 0) throw new Error("STOCK_CHANGED");
      }

      const insertedItems = await tx
        .insert(orderItems)
        .values(
          lines.map((line) => ({
            orderId: placedOrder.id,
            variantId: line.variantId,
            productSlug: line.productSlug,
            productName: line.productName,
            imageKey: line.imageKey,
            size: line.size,
            unitPriceCents: line.unitPriceCents,
            quantity: line.quantity,
            lineTotalCents: line.lineTotalCents,
          })),
        )
        .returning();

      // The bag has become an order; the rows go so the header badge and the
      // cart page agree immediately.
      await tx.delete(cartItems).where(eq(cartItems.cartId, input.cartId));
      await tx
        .update(carts)
        .set({ updatedAt: new Date() })
        .where(eq(carts.id, input.cartId));

      return { ok: true, order: placedOrder, items: insertedItems };
    });
  } catch (error) {
    logger.error(LogEvents.orderCreated, {
      problem: "checkout transaction rolled back",
      cartId: input.cartId,
      ...describeError(error),
    });

    return {
      ok: false,
      error: "We couldn't place that order just now. Nothing was charged — please try again.",
    };
  }
}

/**
 * pending_payment -> paid.
 *
 * Conditional on the current status, so a replayed webhook (Stripe retries for
 * up to three days) reports `false` and changes nothing the second time.
 */
export async function markOrderPaid(orderId: string): Promise<boolean> {
  const updated = await db
    .update(orders)
    .set({ status: "paid", updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending_payment")))
    .returning({ id: orders.id, reference: orders.reference });

  const [row] = updated;
  if (!row) return false;

  logger.info(LogEvents.paymentSucceeded, { orderId, reference: row.reference });
  return true;
}

/**
 * pending_payment -> cancelled, and the reserved stock goes back on the shelf.
 *
 * Used when a payment fails or a Stripe session expires without being paid.
 * Only a still-pending order is touched, so a late duplicate event can never
 * cancel an order that was already paid, and stock is never restored twice.
 */
export async function cancelOrderAndRestock(orderId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const canceled = await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, "pending_payment")))
      .returning({ id: orders.id, reference: orders.reference });

    const [row] = canceled;
    if (!row) return false;

    const items = await tx
      .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));

    for (const item of items) {
      await tx
        .update(productVariants)
        .set({ stock: sql`${productVariants.stock} + ${item.quantity}` })
        .where(eq(productVariants.id, item.variantId));
    }

    logger.info(LogEvents.orderCancelled, {
      orderId,
      reference: row.reference,
      restoredUnits: items.reduce((sum, item) => sum + item.quantity, 0),
    });

    return true;
  });
}
