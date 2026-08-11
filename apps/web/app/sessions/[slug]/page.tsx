import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { relativeTime } from "@/lib/relative-time";
import { ChatClient } from "@/src/features/chat/chat-client";
import { ThreadHistoryView } from "@/src/features/chat/thread-history-view";
import { SessionWrapUp } from "@repo/ui/chat-cards";

// A generic, static title — this page renders the user's own private
// conversation, which must never end up in a <title> or shared metadata.
export const metadata: Metadata = { title: "Session" };

/** Whether the model's own session_complete card is already sitting in this
 * transcript (#117). When it is, the page must not draw a second wrap-up
 * under the chat — it would repeat the same outcome text twice. A session
 * ended with the manual control has no such part, so that one gets the
 * page-level wrap-up instead. */
function hasCompletionCard(messages: { parts: unknown }[]): boolean {
  return messages.some((message) =>
    (Array.isArray(message.parts) ? message.parts : []).some(
      (part) =>
        (part as { type?: string } | null)?.type === "tool-session_complete",
    ),
  );
}

function Crumb({ title }: { title: string }) {
  return (
    <BreadcrumbPortal>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              render={<Link href="/" />}
              className="text-accent-foreground/70 hover:text-accent-foreground"
            >
              Home
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-accent-foreground/50" />
          <BreadcrumbItem>
            <BreadcrumbLink
              render={<Link href="/sessions" />}
              className="text-accent-foreground/70 hover:text-accent-foreground"
            >
              Sessions
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-accent-foreground/50" />
          <BreadcrumbItem>
            <BreadcrumbPage className="text-accent-foreground">
              {title}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </BreadcrumbPortal>
  );
}

export default async function SessionDetailPage({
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
  const user = session.user;

  // IDOR guard: scope every lookup to profileId directly (both slug and the
  // raw-id fallback for a pre-backfill legacy row) so a session that
  // belongs to someone else — or doesn't exist — looks identical.
  const profileId = await resolveProfileId(user.id);
  const thread = await prisma.chatThread.findFirst({
    where: { profileId, OR: [{ slug }, { id: slug }] },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      technique: { select: { name: true } },
    },
  });

  if (thread) {
    const initialMessages: UIMessage[] = thread.messages.map((m) => ({
      id: m.id,
      role: m.role as UIMessage["role"],
      parts: m.parts as UIMessage["parts"],
    }));

    // A session thread (#105) is a fully distinct screen: technique name,
    // an in-progress/completed indicator, and a border accent — everything
    // else (main threads, and "app" ConversationSummary rows below) stays
    // the plain conversation view. A completed session also shows its
    // wrap-up (#117) under the transcript — unless the model's own
    // session_complete card is already in it.
    const isSession = thread.kind === "session";
    // A completed session is a wrapped-up record, not a live thread — no
    // composer, so it can be read back but never accidentally continued.
    // An in-progress session (and the persistent main thread, which never
    // completes) still gets the full live ChatClient.
    const isCompletedSession = isSession && thread.status === "completed";
    const latestMessageId = thread.messages.at(-1)?.id ?? null;

    return (
      <div className="flex flex-col">
        <Crumb title={thread.title ?? "Untitled conversation"} />
        <PageIntro>
          <PageIntro.Main>
            {isSession && thread.technique && (
              <PageIntro.Eyebrow className="flex items-center gap-2">
                {thread.technique.name}
                <Badge
                  variant={
                    thread.status === "completed" ? "secondary" : "default"
                  }
                >
                  {thread.status === "completed" ? "Completed" : "In progress"}
                </Badge>
              </PageIntro.Eyebrow>
            )}
            <PageIntro.Title>
              {thread.title ?? "Untitled conversation"}
            </PageIntro.Title>
            {isSession && (
              <Link
                href="/you"
                className="text-sm text-muted-foreground underline hover:no-underline"
              >
                Back to main thread
              </Link>
            )}
          </PageIntro.Main>
        </PageIntro>

        <div
          className={cn(
            "mx-auto flex w-full container-narrow flex-1 flex-col",
            isSession && "border-2 border-accent",
          )}
        >
          {isCompletedSession ? (
            latestMessageId ? (
              <ThreadHistoryView threadId={thread.id} anchorId={latestMessageId} />
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Nothing here yet.</p>
            )
          ) : (
            <ChatClient threadId={thread.id} initialMessages={initialMessages} isSession={isSession} />
          )}
          {isCompletedSession &&
            !hasCompletionCard(thread.messages) && (
              <div className="pb-8">
                <SessionWrapUp
                  techniqueName={thread.technique?.name}
                  outcomeSummary={thread.outcomeSummary}
                  backHref={null}
                />
              </div>
            )}
        </div>
      </div>
    );
  }

  const summary = await prisma.conversationSummary.findFirst({
    where: { profileId, OR: [{ slug }, { id: slug }] },
  });

  if (!summary) {
    notFound();
  }

  return (
    <div className="flex flex-col">
      <Crumb title={summary.title} />
      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>
            {relativeTime(summary.createdAt)}
          </PageIntro.Eyebrow>
          <PageIntro.Title>{summary.title}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 py-16">
        <section className="flex flex-col gap-4">
          <p className="text-lg leading-relaxed text-muted-foreground text-balance">
            {summary.summary}
          </p>
        </section>
      </div>
    </div>
  );
}
