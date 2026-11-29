/**
 * Module / cart — types
 * ---------------------
 * Plain data shapes shared between the cart's queries, its actions and the UI.
 * They live in their own file because `actions.ts` starts with "use server",
 * and a "use server" file may only export async functions.
 */

export interface CartLine {
  itemId: string;
  variantId: string;
  quantity: number;
  /** Remaining stock for this variant, so the UI can cap the stepper. */
  stock: number;
  size: string;
  sku: string;
  productSlug: string;
  productName: string;
  imageKey: string;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface CartView {
  id: string | null;
  lines: CartLine[];
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

/** Server Actions can only return serialisable values — never an Error. */
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };
