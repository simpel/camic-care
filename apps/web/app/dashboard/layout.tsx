import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });

  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }

  // Nav (incl. mobile) lives in each page's header via <DashboardNav />.
  return <div className="flex min-h-screen flex-col">{children}</div>;
}
