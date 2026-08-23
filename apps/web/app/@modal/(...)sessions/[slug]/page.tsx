import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { checkAccessForSession } from "@/lib/require-app-access";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { resolveSessionOrSummary } from "@/src/features/sessions/resolve-session";
import { SessionDetailModalClient } from "@/src/features/chat/session-detail-modal-client";
import type { SessionDetailModalData } from "@/src/features/chat/session-detail-modal";

/**
 * The `(...)` intercepts a client-side navigation to `/sessions/{slug}`
 * from anywhere in the app (technique pages, the sessions card, a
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
  const [{ slug }, h] = await Promise.all([params, headers()]);
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }

  // The access gate and the session/summary lookup are independent of each
  // other — the lookup only needs `session.user.id`, not the gate's
  // verdict — so they run concurrently instead of the gate blocking a query
  // that doesn't depend on it (same fix as `app/you/page.tsx`).
  const [access, resolved] = await Promise.all([
    checkAccessForSession(session),
    resolveSessionOrSummary(session.user.id, slug),
  ]);
  if (access.status === "no-access") {
    redirect(`/waitlist?email=${encodeURIComponent(access.email)}`);
  }
  if (resolved.kind === "not_found") {
    notFound();
  }

  const data: SessionDetailModalData =
    resolved.kind === "thread" ? { kind: "thread", thread: resolved.thread } : { kind: "summary", summary: resolved.summary };

  return <SessionDetailModalClient data={data} dismiss={{ mode: "back" }} />;
}
