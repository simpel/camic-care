"use client";

import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const SCROLL_GAP = 16;

type SectionEntry = { id: string; label: string };

type PageSectionContextValue = {
  registerSection: (entry: SectionEntry) => () => void;
  sections: SectionEntry[];
  activeId: string | null;
  menuHeight: number;
  setMenuHeight: (height: number) => void;
};

const PageSectionContext = React.createContext<PageSectionContextValue | null>(null);

function usePageSectionContext(component: string) {
  const context = React.useContext(PageSectionContext);
  if (!context) {
    throw new Error(`${component} must be used within a <PageSectionProvider>`);
  }
  return context;
}

function PageSectionProvider({ children }: { children: React.ReactNode }) {
  const [sections, setSections] = React.useState<SectionEntry[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [menuHeight, setMenuHeight] = React.useState(0);

  const registerSection = React.useCallback((entry: SectionEntry) => {
    setSections((prev) => (prev.some((s) => s.id === entry.id) ? prev : [...prev, entry]));
    return () => {
      setSections((prev) => prev.filter((s) => s.id !== entry.id));
    };
  }, []);

  React.useEffect(() => {
    if (sections.length === 0) {
      return;
    }

    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length === 0) {
          return;
        }
        const topMost = visible.reduce((a, b) =>
          a.boundingClientRect.top <= b.boundingClientRect.top ? a : b
        );
        setActiveId(topMost.target.id);
      },
      { rootMargin: `-${menuHeight + SCROLL_GAP}px 0px -70% 0px`, threshold: 0 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections, menuHeight]);

  const value = React.useMemo(
    () => ({ registerSection, sections, activeId, menuHeight, setMenuHeight }),
    [registerSection, sections, activeId, menuHeight]
  );

  return <PageSectionContext.Provider value={value}>{children}</PageSectionContext.Provider>;
}

function PageSectionMenu({ className }: { className?: string }) {
  const { sections, activeId, setMenuHeight } = usePageSectionContext("PageSectionMenu");
  const menuRef = React.useRef<HTMLDivElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [showLeftFade, setShowLeftFade] = React.useState(false);
  const [showRightFade, setShowRightFade] = React.useState(false);

  const updateFades = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setShowLeftFade(el.scrollLeft > 0);
    setShowRightFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  React.useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setMenuHeight(el.offsetHeight));
    observer.observe(el);
    setMenuHeight(el.offsetHeight);
    return () => observer.disconnect();
  }, [setMenuHeight]);

  React.useEffect(() => {
    updateFades();
    window.addEventListener("resize", updateFades);
    return () => window.removeEventListener("resize", updateFades);
  }, [updateFades, sections]);

  if (sections.length === 0) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      data-slot="page-section-menu"
      className={cn("sticky top-0 z-30 -mx-4 border-b bg-background px-4", className)}
    >
      <div className="relative">
        {showLeftFade && (
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-background to-transparent" />
        )}
        <div
          ref={scrollRef}
          onScroll={updateFades}
          className="flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              data-active={section.id === activeId}
              onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[active=true]:bg-muted data-[active=true]:text-foreground"
            >
              {section.label}
            </button>
          ))}
        </div>
        {showRightFade && (
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-background to-transparent" />
        )}
      </div>
    </div>
  );
}

type PageSectionOwnProps = { id: string } & (
  | { inMenu: true; menuLabel: string }
  | { inMenu?: false; menuLabel?: never }
);

type PageSectionProps = PageSectionOwnProps &
  Omit<React.ComponentProps<"section">, "id">;

function PageSection({ id, inMenu, menuLabel, className, style, children, ...props }: PageSectionProps) {
  const { registerSection, menuHeight } = usePageSectionContext("PageSection");

  React.useEffect(() => {
    if (!inMenu) return;
    return registerSection({ id, label: menuLabel });
  }, [inMenu, menuLabel, id, registerSection]);

  return (
    <section
      id={id}
      data-slot="page-section"
      style={{ scrollMarginTop: menuHeight + SCROLL_GAP, ...style }}
      className={cn("flex flex-col gap-3", className)}
      {...props}
    >
      {children}
    </section>
  );
}

function PageSectionHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-section-header"
      className={cn("flex items-start justify-between gap-2", className)}
      {...props}
    />
  );
}

function PageSectionTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="page-section-title" className={cn("text-lg font-semibold", className)} {...props} />;
}

function PageSectionDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p data-slot="page-section-description" className={cn("text-sm text-muted-foreground", className)} {...props} />
  );
}

function PageSectionActions({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="page-section-actions" className={cn("flex items-center gap-2", className)} {...props} />;
}

function PageSectionActionsItem({ className, variant = "outline", size = "sm", ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button data-slot="page-section-actions-item" variant={variant} size={size} className={className} {...props} />
  );
}

function PageSectionContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="page-section-content" className={className} {...props} />;
}

PageSectionActions.Item = PageSectionActionsItem;
PageSection.Header = PageSectionHeader;
PageSection.Title = PageSectionTitle;
PageSection.Description = PageSectionDescription;
PageSection.Actions = PageSectionActions;
PageSection.Content = PageSectionContent;

export {
  PageSectionProvider,
  PageSectionMenu,
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
  PageSectionDescription,
  PageSectionActions,
  PageSectionActionsItem,
  PageSectionContent,
};
