import Link from "next/link";
import type { ComponentProps } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Area, School, Technique } from "@repo/db";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { TechniqueInlineCard } from "@/src/features/techniques/technique-inline-card";

type TechniqueWithRelations = Technique & { school: School; area: Area };

// Matches a `{{technique:some-slug}}` marker on its own line in heroBody —
// the seed content's way of saying "render the technique card here" without
// a full markdown-directive parser for what's currently at most two
// references per article.
const TECHNIQUE_MARKER = /\{\{technique:([a-z0-9-]+)\}\}/g;

// heroBody (packages/db/prisma/seed/schools-and-areas.ts) is authored as
// Markdown. Headings, paragraphs, lists, emphasis and inline links are all
// styled by `@tailwindcss/typography`'s `prose` on the wrapper below —
// `app/globals.css` points the plugin's `--tw-prose-*` properties at the
// design tokens, so this file no longer carries a per-element class map.
// (It used to, and mdx-components.tsx carried a second, subtly different one
// for the same elements; the two drifted.)
//
// Only two mappings are left, and neither is about typography:
//   - `a`, so an internal link routes through `next/link` instead of a full
//     page load. `prose` styles it.
//   - the table family, because GFM tables render as the design system's own
//     `Table` components rather than prose's bare `<table>`. Wrapped in
//     `not-prose` so the plugin's own table/th/td rules don't fight those
//     components; `Table` supplies its own `overflow-x-auto` container, so a
//     wide table scrolls inside the measure instead of stretching it.
const AREA_MARKDOWN_COMPONENTS = {
  a: ({ href, ...props }: ComponentProps<"a">) =>
    href?.startsWith("/") ? (
      <Link href={href} {...props} />
    ) : (
      <a href={href} {...props} />
    ),
  table: ({ ...props }) => (
    <div className="not-prose my-8">
      <Table {...props} />
    </div>
  ),
  thead: ({ ...props }) => <TableHeader {...props} />,
  tbody: ({ ...props }) => <TableBody {...props} />,
  tr: ({ ...props }) => <TableRow {...props} />,
  th: ({ ...props }) => <TableHead className="whitespace-normal" {...props} />,
  td: ({ ...props }) => <TableCell className="whitespace-normal align-top" {...props} />,
};

export function AreaMarkdown({
  content,
  techniques,
}: {
  content: string;
  techniques: TechniqueWithRelations[];
}) {
  const techniqueBySlug = new Map(techniques.map((technique) => [technique.slug, technique]));

  // String.split with a capturing group keeps the delimiters in the result,
  // alternating markdown text and marker slugs: [text, slug, text, slug, ...].
  const segments = content.split(TECHNIQUE_MARKER);

  // `prose prose-lg` matches the article layout, so an area's body copy and a
  // /library/articles article read identically. It also caps the measure at
  // 65ch — this body used to inherit the page's `container-standard`
  // (`max-w-7xl`), running long-form text the full 1280px.
  //
  // No `flex flex-col gap-*`: prose owns the spacing between blocks, and a
  // flex gap would stack on top of its margins. The interleaved
  // `TechniqueInlineCard`s opt out via their own `not-prose`, so they keep
  // their card styling and get their spacing from the `my-6` here.
  return (
    <div className="prose prose-lg mx-auto w-full">
      {segments.map((segment, index) => {
        // Even indices are markdown text, odd indices are captured slugs.
        if (index % 2 === 1) {
          const technique = techniqueBySlug.get(segment);
          if (!technique) {
            console.warn(`AreaMarkdown: no technique found for slug "${segment}"`);
            return null;
          }
          return (
            <div key={segment} className="my-6">
              <TechniqueInlineCard technique={technique} />
            </div>
          );
        }

        if (!segment.trim()) return null;

        return (
          <Markdown
            key={index}
            remarkPlugins={[remarkGfm]}
            components={AREA_MARKDOWN_COMPONENTS}
          >
            {segment}
          </Markdown>
        );
      })}
    </div>
  );
}
