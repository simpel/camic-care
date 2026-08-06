/**
 * Builds an absolute URL to a /learn article for use inside an email.
 * Trimmed down from apps/web/lib/learn.ts's `learnUrl` — email templates
 * live in @repo/ui and can't import that app-specific module (it also pulls
 * in the full /learn article content library, which emails don't need),
 * so only the URL-building piece is duplicated here.
 */
export function learnUrl(slug: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/learn/${slug}`;
}
