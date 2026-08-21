import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Heading } from "@repo/ui/components/heading";

/**
 * Per-page title block — plain page content, not a colored hero (that banner
 * was `PageHeader`, removed in #124 once its breadcrumb moved into the
 * persistent `SiteHeader`; see `BreadcrumbPortal`). `pt-20` clears the fixed
 * `SiteHeader`'s own height (80px) since this is the first thing in a page's
 * flow.
 */
function PageIntro({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-intro"
      className={cn(
        "mx-auto grid w-full container-standard grid-cols-1 gap-x-16 gap-y-4 px-4 pt-20 pb-8",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function PageIntroMain({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-intro-main"
      className={cn(
        "relative flex w-full flex-col items-start gap-y-4",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function PageIntroEyebrow({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="page-intro-eyebrow"
      className={cn(
        "font-heading text-lg font-normal text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function PageIntroActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-intro-actions"
      className={cn(
        "flex flex-wrap items-center gap-3",
        className,
      )}
      {...props}
    />
  );
}

function PageIntroTitle({
  as = "h1",
  size = "h2",
  className,
  ...props
}: React.ComponentProps<typeof Heading>) {
  return (
    <Heading
      as={as}
      size={size}
      data-slot="page-intro-title"
      className={className}
      {...props}
    />
  );
}

function PageIntroDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="page-intro-description"
      // `max-w-prose` (65ch), not `max-w-xl`: the description is body copy,
      // so it gets the same measure as every other text block on the site.
      // A dozen call sites used to append `className="max-w-prose"` to undo
      // the `max-w-xl` this had before — that's the default now.
      className={cn(
        "max-w-prose text-xl text-muted-foreground text-balance",
        className,
      )}
      {...props}
    />
  );
}

PageIntro.Main = PageIntroMain;
PageIntro.Eyebrow = PageIntroEyebrow;
PageIntro.Title = PageIntroTitle;
PageIntro.Description = PageIntroDescription;
PageIntro.Actions = PageIntroActions;

export {
  PageIntro,
  PageIntroMain,
  PageIntroEyebrow,
  PageIntroTitle,
  PageIntroDescription,
  PageIntroActions,
};
