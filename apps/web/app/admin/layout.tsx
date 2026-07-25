import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });

  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }
  if (!isAdminSession(session)) {
    redirect("/you");
  }

  return <>{children}</>;
}
