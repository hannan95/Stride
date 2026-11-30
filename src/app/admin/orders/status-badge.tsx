import type { OrderStatus } from "@/modules/orders";
import { orderStatusLabel } from "@/modules/orders";

/**
 * A colour per order state, so the list can be scanned without reading it.
 * Paid and fulfilled are happy paths; cancelled is muted; awaiting payment is
 * the one that needs someone to look at it.
 */
const TONE: Record<OrderStatus, string> = {
  pending_payment: "bg-amber-100 text-amber-900",
  paid: "bg-volt text-ink",
  fulfilled: "bg-ink text-paper",
  cancelled: "bg-paper-dim text-muted",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase ${TONE[status]}`}
    >
      {orderStatusLabel(status)}
    </span>
  );
}
