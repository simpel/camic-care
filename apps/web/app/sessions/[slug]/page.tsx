import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { checkAccessForSession } from "@/lib/require-app-access";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { resolveSessionOrSummary } from "@/src/features/sessions/resolve-session";
import { SessionDetailModalClient } from "@/src/features/chat/session-detail-modal-client";
import type { SessionDetailModalData } from "@/src/features/chat/session-detail-modal";

// A generic, static title — this page renders the user's own private
// conversation, which must never end up in a <title> or shared metadata.
export const metadata: Metadata = { title: "Session" };

/**
 * Hard-load fallback for `/sessions/{slug}` (bookmark, refresh, shared
 * link, or any arrival that isn't a client-side nav from elsewhere in the
 * app) — the `(...)sessions/[slug]` intercepted route
 * (`app/@modal/(...)sessions/[slug]/page.tsx`) handles the common
 * in-app-navigation case by overlaying whatever page you clicked from.
 * There's no page to overlay here, so this one renders the dialog on its
 * own and dismissing it navigates to `/you` instead of going back — a
 * session is always a dialog, never a standalone page (#? — same rule
 * `SessionSheet` already follows for a freshly-started one).
 */
export default async function SessionDetailPage({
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

  return <SessionDetailModalClient data={data} dismiss={{ mode: "push", href: "/you" }} />;
}
