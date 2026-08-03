import type { Metadata } from "next";
import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { APP_NAME } from "@/lib/app-name";
import { publicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = publicPageMetadata({
  title: "Privacy",
  description: `What ${APP_NAME} collects, why, who it's shared with, and how to get it deleted.`,
  path: "/privacy",
});

export default async function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <BreadcrumbPortal>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/privacy" />}
                className="text-accent-foreground hover:underline"
              >
                Privacy
              </BreadcrumbLink>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <main className="mx-auto flex w-full container-standard flex-col gap-8 px-4 pt-24 pb-16">
        {children}
      </main>
    </div>
  );
}
