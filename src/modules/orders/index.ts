/**
 * Module / orders — public surface
 * --------------------------------
 * Schema plus the reads the admin panel uses. `./actions.ts` starts with
 * "use server" and is imported directly by the admin order pages.
 */
export {
  orderItems,
  orderStatusEnum,
  orders,
  type Order,
  type OrderItem,
  type OrderStatus,
} from "./schema";
export {
  countOrdersByUser,
  getOrderById,
  getOrderByReference,
  listOrders,
  listOrdersForUser,
  ORDER_STATUSES,
  orderStatusLabel,
  type OrderDetail,
  type OrderSummary,
} from "./queries";
export {
  cancelOrderAndRestock,
  markOrderPaid,
  placeOrder,
  type CheckoutAddress,
  type PlaceOrderResult,
} from "./checkout";
export { initialCheckoutState, type CheckoutFormState } from "./types";
export { statusFromQuery, type StatusNote } from "./order-status-note";
