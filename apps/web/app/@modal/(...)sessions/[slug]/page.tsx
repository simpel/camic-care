import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { resolveSessionOrSummary } from "@/src/features/sessions/resolve-session";
import { SessionDetailModalClient } from "@/src/features/chat/session-detail-modal-client";
import type { SessionDetailModalData } from "@/src/features/chat/session-detail-modal";

/**
 * The `(...)` intercepts a client-side navigation to `/sessions/{slug}`
 * from anywhere in the app (technique pages, the sessions_list card, a
 * "View session" reference card mid-chat) and renders it into the root
 * layout's `@modal` slot instead of replacing the page you were on — so
 * the page underneath (most often `/you`) stays mounted behind the dialog.
 * A hard load of the same URL never runs this file; `app/sessions/[slug]`
 * is the fallback for that. See `resolve-session.ts` for the shared query
 * both share.
 */
export default async function InterceptedSessionModal({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }

  const resolved = await resolveSessionOrSummary(session.user.id, slug);
  if (resolved.kind === "not_found") {
    notFound();
  }

  const data: SessionDetailModalData =
    resolved.kind === "thread" ? { kind: "thread", thread: resolved.thread } : { kind: "summary", summary: resolved.summary };

  return <SessionDetailModalClient data={data} dismiss={{ mode: "back" }} />;
}
