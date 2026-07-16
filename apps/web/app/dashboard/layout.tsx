import { headers } from "next/headers";
import { redirect } from "next/navigation";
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
      {/* On desktop the logout lives in the header; on mobile there's no room
          there, so surface it in a footer instead. */}
      <footer className="mt-auto border-t border-border p-4 sm:hidden">
        <LogoutButton className="w-full" />
      </footer>
    </div>
  );
}
