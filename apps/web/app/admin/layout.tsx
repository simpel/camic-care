import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { AdminSidebar } from "./admin-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@repo/ui/shadcn/components/ui/sidebar";
import { Separator } from "@repo/ui/shadcn/components/ui/separator";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });

  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }
  if (session.user.role !== "admin") {
    redirect("/dashboard");
  }

  const user = {
    name: session.user.name || session.user.email,
    email: session.user.email,
    role: session.user.role as "user" | "admin",
  };

  return (
    <SidebarProvider>
      <AdminSidebar user={user} />
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4!" />
          <span className="text-sm font-medium">Admin</span>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
