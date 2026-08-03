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
        "mx-auto grid w-full container-standard grid-cols-1 gap-x-16 gap-y-4 px-4 pt-20 pb-8 has-[[data-slot=page-intro-aside]]:sm:grid-cols-2",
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
        "relative flex max-w-2xl flex-col items-start gap-y-4",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function PageIntroAside({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  if (React.Children.count(children) === 0) {
    return null;
  }

  return (
    <div
      data-slot="page-intro-aside"
      className={cn("hidden h-full flex-col justify-center sm:flex", className)}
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
      className={cn(
        "max-w-xl text-xl text-muted-foreground text-balance",
        className,
      )}
      {...props}
    />
  );
}

PageIntro.Main = PageIntroMain;
PageIntro.Aside = PageIntroAside;
PageIntro.Eyebrow = PageIntroEyebrow;
PageIntro.Title = PageIntroTitle;
PageIntro.Description = PageIntroDescription;

export {
  PageIntro,
  PageIntroMain,
  PageIntroAside,
  PageIntroEyebrow,
  PageIntroTitle,
  PageIntroDescription,
};
