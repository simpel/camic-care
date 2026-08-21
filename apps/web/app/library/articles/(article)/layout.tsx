/**
 * Typography wrapper for a single /library/articles article.
 *
 * A route group (not a path segment) purely so this can apply to the articles
 * and *not* to the articles index, which shares `../layout.tsx` but is a
 * four-column card grid that must not be capped at a prose measure. URLs are
 * unchanged: `/library/articles/<slug>`.
 *
 * `prose prose-lg` is the whole typographic contract for an article. It caps
 * the measure at 65ch — article bodies used to inherit `container-standard`
 * (`max-w-7xl`), so long-form copy ran the full 1280px — and owns the vertical
 * rhythm between blocks. `prose-lg` rather than plain `prose` because body
 * copy on this site is `text-lg`.
 *
 * Deliberately no `flex flex-col gap-*`: prose sets per-element margins, and a
 * flex gap on the container would stack on top of them. Deliberately no
 * `dark:prose-invert` either — `app/globals.css` maps `--tw-prose-*` onto
 * design tokens that already flip under `.dark`, so one mapping covers both
 * themes.
 *
 * Blocks that are design-system components rather than prose (`Disclaimer`,
 * `ArticleCta`, `ArticleHeroImage`, `ArticleEvidenceSources`) opt out with the
 * plugin's `not-prose` on their own root.
 */
export default function ArticleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="prose prose-lg mx-auto w-full px-4 pt-24 pb-16">
      {children}
    </main>
  );
}
