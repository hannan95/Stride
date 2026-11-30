import { Suspense } from "react";
import { isAdminEmail, listAccounts } from "@/modules/auth";
import { countOrdersByUser } from "@/modules/orders";
import { formatDay } from "../format";

export const metadata = { title: "Accounts" };

export default function AdminUsersPage() {
  return (
    <div>
      <h2 className="text-xl font-black tracking-tight">Accounts</h2>
      <p className="mt-1 text-sm text-muted">
        Everyone who has signed up, newest first. Admin access comes from the{" "}
        <code className="font-mono text-xs">ADMIN_EMAILS</code> environment variable — the tag below
        shows who is on the list right now.
      </p>

      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading accounts…</p>}>
        <AccountTable />
      </Suspense>
    </div>
  );
}

async function AccountTable() {
  const [accounts, ordersByUser] = await Promise.all([listAccounts(), countOrdersByUser()]);

  if (accounts.length === 0) {
    return (
      <p className="mt-6 rounded-2xl border border-ink/10 px-5 py-12 text-center text-sm text-muted">
        No accounts yet. The first person to use “Create account” appears here.
      </p>
    );
  }

  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full border-y border-ink/10 text-left text-sm">
        <thead>
          <tr className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
            <th className="py-3 pr-4 font-semibold">Name</th>
            <th className="py-3 pr-4 font-semibold">Email</th>
            <th className="py-3 pr-4 font-semibold">Joined</th>
            <th className="py-3 pr-4 font-semibold">Orders</th>
            <th className="py-3 font-semibold">Access</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/10">
          {accounts.map((account) => {
            const orderCount = ordersByUser.get(account.id) ?? 0;

            return (
              <tr key={account.id}>
                <td className="py-3 pr-4 font-semibold">{account.name || "—"}</td>
                <td className="py-3 pr-4 text-muted">{account.email}</td>
                <td className="py-3 pr-4 text-xs text-muted">{formatDay(account.createdAt)}</td>
                <td className="tabular py-3 pr-4">{orderCount || "—"}</td>
                <td className="py-3">
                  {isAdminEmail(account.email) ? (
                    <span className="rounded-full bg-volt px-3 py-1 text-[11px] font-bold uppercase">
                      Admin
                    </span>
                  ) : (
                    <span className="text-xs text-muted">Shopper</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="mt-3 text-xs text-muted">
        {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
      </p>
    </div>
  );
}
