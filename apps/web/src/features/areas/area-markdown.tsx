import Link from "next/link";
import type { ComponentProps } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Area, School, Technique } from "@repo/db";
import { Heading } from "@repo/ui/components/heading";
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
// Markdown — this maps it onto the site's own typographic and table
// components instead of react-markdown's bare HTML defaults.
const AREA_MARKDOWN_COMPONENTS = {
  h2: ({ ...props }) => (
    <Heading as="h2" size="h3" className="mt-4 first:mt-0" {...props} />
  ),
  h3: ({ ...props }) => (
    <Heading as="h3" size="h4" className="mt-2" {...props} />
  ),
  p: ({ ...props }) => (
    <p className="text-lg leading-relaxed text-muted-foreground" {...props} />
  ),
  ul: ({ ...props }) => (
    <ul className="list-disc space-y-2 pl-6 text-lg leading-relaxed text-muted-foreground" {...props} />
  ),
  ol: ({ ...props }) => (
    <ol className="list-decimal space-y-2 pl-6 text-lg leading-relaxed text-muted-foreground" {...props} />
  ),
  strong: ({ ...props }) => <strong className="font-semibold text-foreground" {...props} />,
  a: ({ href, ...props }: ComponentProps<"a">) => (
    <Link
      href={href ?? "#"}
      className="font-medium text-foreground underline underline-offset-2 hover:text-accent"
      {...props}
    />
  ),
  table: ({ ...props }) => <Table {...props} />,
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

  return (
    <div className="flex flex-col gap-6">
      {segments.map((segment, index) => {
        // Even indices are markdown text, odd indices are captured slugs.
        if (index % 2 === 1) {
          const technique = techniqueBySlug.get(segment);
          if (!technique) {
            console.warn(`AreaMarkdown: no technique found for slug "${segment}"`);
            return null;
          }
          return <TechniqueInlineCard key={segment} technique={technique} />;
        }

        if (!segment.trim()) return null;

        return (
          <Markdown
            // eslint-disable-next-line react/no-array-index-key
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
