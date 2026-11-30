"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertAdmin } from "@/modules/auth";
import { db } from "@/shared/db";
import { LogEvents, logger } from "@/shared/logging";
import { orders } from "./schema";

/**
 * Module / orders — admin write side
 * ----------------------------------
 * The one thing staff change on an existing order is its status. Prices and
 * line items are a receipt and stay frozen.
 */

const statusSchema = z.object({
  orderId: z.uuid(),
  status: z.enum(["pending_payment", "paid", "fulfilled", "cancelled"]),
});

export async function updateOrderStatus(formData: FormData): Promise<void> {
  const admin = await assertAdmin();

  const parsed = statusSchema.safeParse({
    orderId: formData.get("orderId"),
    status: formData.get("status"),
  });

  if (!parsed.success) redirect("/admin/orders?error=That%20status%20isn%27t%20valid.");

  const { orderId, status } = parsed.data;

  await db.update(orders).set({ status, updatedAt: new Date() }).where(eq(orders.id, orderId));

  logger.info(LogEvents.orderStatusChanged, { orderId, status, by: admin.id });

  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  redirect(`/admin/orders/${orderId}?saved=1`);
}
