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
import { publicPageMetadata } from "@/lib/metadata";

// Applies to every /library/articles page (the index and each article)
// unless a page overrides a field with its own `export const metadata`.
export const metadata: Metadata = {
  ...publicPageMetadata({
    title: "Articles",
    description:
      "Practical mental-health guides — panic, spiralling thoughts, low motivation, harsh self-talk — plus a plain-language look at how Camic Health's insights work.",
    path: "/library/articles",
  }),
  title: {
    template: "%s | Camic Health",
    default: "Articles | Camic Health",
  },
};

export default async function ArticlesLayout({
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
                render={<Link href="/library" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Library
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/library/articles" />}
                className="text-accent-foreground hover:underline"
              >
                Articles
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
