import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "@/server/auth";
import { getUserDailyGoal } from "@/server/goal";
import { AccountPanel } from "./account-panel";
import { resolveAccountAccess } from "./guard";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default async function AccountPage() {
  const session = await getServerSession(await headers());
  const user = resolveAccountAccess(session, redirect);
  const dailyGoal = await getUserDailyGoal(user.id);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-md px-4 py-12"
    >
      <h1 className="text-3xl font-bold">Account</h1>
      <div className="mt-6">
        <AccountPanel
          name={user.name}
          email={user.email}
          initialDailyGoal={dailyGoal}
        />
      </div>
    </main>
  );
}
