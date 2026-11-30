/**
 * Module / cart — public surface
 * ------------------------------
 * `actions.ts` is deliberately not re-exported here: it starts with "use server"
 * and must be imported directly by the components that submit to it, so a client
 * component never drags `queries.ts` (and therefore Postgres) into its bundle.
 */
export {
  CART_COOKIE,
  emptyCart,
  FLAT_SHIPPING_CENTS,
  FREE_SHIPPING_THRESHOLD_CENTS,
  getCartItemCount,
  getCartView,
  shippingCentsFor,
} from "./queries";
export { cartItems, carts, type Cart, type CartItem } from "./schema";
export type { ActionResult, CartLine, CartView } from "./types";
