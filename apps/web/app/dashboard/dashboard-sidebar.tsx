"use client";

import { useRouter } from "next/navigation";
import { AppSidebar, type AppSidebarUser } from "@repo/ui/components/app-sidebar";
import { authClient } from "@/lib/auth-client";

export function DashboardSidebar({ user }: { user: AppSidebarUser }) {
  const router = useRouter();

  async function handleLogout() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return <AppSidebar user={user} onLogout={handleLogout} />;
}
