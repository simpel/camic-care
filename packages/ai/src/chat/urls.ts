/** Links the assistant can put in a reply. Absolute, because the same text is
 * read outside the app too (summaries, the MCP connector). */
function siteUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030"}${path}`;
}

export function techniqueUrl(slug: string): string {
  return siteUrl(`/techniques/${slug}`);
}

/** Null for a loose exercise submission, which has no page of its own. */
export function sessionUrl(session: {
  id: string;
  kind: "practice" | "conversation" | "exercise";
  slug: string | null;
}): string | null {
  switch (session.kind) {
    case "practice":
      return siteUrl(`/sessions/${session.id}`);
    case "conversation":
      return siteUrl(`/sessions/${session.slug ?? session.id}`);
    case "exercise":
      return null;
  }
}

/** For a summary that only knows its thread. The page works out whether that is
 * a session or the main chat. */
export function threadUrl(threadIdOrSlug: string): string {
  return siteUrl(`/sessions/${threadIdOrSlug}`);
}

export function billingUrl(): string {
  return siteUrl("/account/billing");
}
