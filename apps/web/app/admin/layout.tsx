import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";

// Applies to every /admin page — internal CMS, never indexed.
export const metadata: Metadata = {
	...privatePageMetadata({ title: "Admin" }),
	title: { template: "%s | Camic Health", default: "Admin | Camic Health" },
};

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
