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

      {/*
        `prose prose-lg` is this page's whole typographic contract — it caps
        the measure at 65ch and owns the vertical rhythm between blocks.
        Body copy used to inherit `container-standard` (`max-w-7xl`), so it
        ran the full 1280px, and `mdx-components.tsx` styled each element by
        hand. Both are gone: `app/globals.css` maps the plugin's
        `--tw-prose-*` properties onto the design tokens.

        No `flex flex-col gap-*` (prose sets per-element margins, which a flex
        gap would stack on top of) and no `dark:prose-invert` (the tokens
        already flip under `.dark`).
      */}
      <main className="prose prose-lg mx-auto w-full px-4 pt-24 pb-16">
        {children}
      </main>
    </div>
  );
}
