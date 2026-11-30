import { desc } from "drizzle-orm";
import { db } from "@/shared/db";
import { user } from "./schema";

/**
 * Module / auth — queries
 * -----------------------
 * Read-only views over the accounts Better Auth created. The admin panel needs
 * "who signed up", which is a plain select on the table we own — never a call
 * into Better Auth's session machinery.
 */

export interface AccountRow {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

export async function listAccounts(): Promise<AccountRow[]> {
  return db
    .select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
    .from(user)
    .orderBy(desc(user.createdAt));
}
