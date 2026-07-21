import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { LogoutButton } from "./logout-button";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });

  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }

  return (
    <div className="flex min-h-screen flex-col">
      {children}
      {/* On desktop, Billing/logout live in each page's header; on mobile
          there's no room there, so surface them in a footer instead. */}
      <footer className="mt-auto flex flex-wrap gap-2 border-t border-border p-4 sm:hidden">
        <Button
          variant="outline"
          render={<Link href="/dashboard/insights" />}
          nativeButton={false}
          className="flex-1"
        >
          Insights
        </Button>
        <Button
          variant="outline"
          render={<Link href="/dashboard/chat" />}
          nativeButton={false}
          className="flex-1"
        >
          Chat
        </Button>
        <Button
          variant="outline"
          render={<Link href="/dashboard/billing" />}
          nativeButton={false}
          className="flex-1"
        >
          Billing
        </Button>
        <Button
          variant="outline"
          render={<Link href="/dashboard/settings" />}
          nativeButton={false}
          className="flex-1"
        >
          Settings
        </Button>
        <LogoutButton className="flex-1" />
      </footer>
    </div>
  );
}
