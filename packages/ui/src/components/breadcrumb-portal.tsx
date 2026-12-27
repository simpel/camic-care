"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { SITE_HEADER_BREADCRUMB_SLOT_ID } from "@repo/ui/components/site-header";

/**
 * A page's breadcrumb trail, portaled into the persistent `SiteHeader`'s
 * breadcrumb slot (#124) rather than rendered where it's written — every
 * page authors this inline, but the trail needs to land in a `SiteHeader`
 * mounted once, above, in the root layout, which has no way to know a given
 * page's trail ahead of time. `useLayoutEffect` (not `useEffect`) finds the
 * slot before paint so there's no visible flash — the slot node itself is
 * already in the initial HTML, empty, since `SiteHeader` renders
 * unconditionally above every page.
 */
function BreadcrumbPortal({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);

  React.useLayoutEffect(() => {
    setSlot(document.getElementById(SITE_HEADER_BREADCRUMB_SLOT_ID));
  }, []);

  if (!slot) return null;

  return createPortal(
    <div
      data-slot="breadcrumb-portal"
      className={cn("flex min-w-0 items-center", className)}
      {...props}
    >
      {children}
    </div>,
    slot,
  );
}

export { BreadcrumbPortal };
