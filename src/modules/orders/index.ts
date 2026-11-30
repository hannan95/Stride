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
  listOrders,
  ORDER_STATUSES,
  orderStatusLabel,
  type OrderDetail,
  type OrderSummary,
} from "./queries";
