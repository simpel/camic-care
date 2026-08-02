import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getEntitlements } from "@repo/billing";
import { getTodaysCheckin } from "@repo/db/queries";
import {
  getCheckinTagVocabulary,
  refreshCheckinTagVocabulary,
} from "@repo/ai/insights";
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
import { greetingForHour } from "@/lib/greeting";
import { CheckinWidget } from "../../src/features/you/checkin-widget";
import { CheckinsLeadIn } from "../../src/features/you/checkins-lead-in";
import { MoodNowPanel } from "../../src/features/you/mood-now-panel";
import { PendingMessageRedirect } from "../../src/features/you/pending-message-redirect";
import { SessionLeadIn } from "../../src/features/you/session-lead-in";
import { UpgradeButton } from "../../src/components/upgrade-button";

export default async function YouPage() {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }
  const user = session.user;
  const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
  const greeting = greetingForHour(new Date().getHours());

  // Read in parallel: the widget renders server-derived state (so a reload or
  // a check-in logged from Claude shows the same thing), and both actions it
  // calls revalidate this path, which re-runs this read.
  const [entitlements, todaysCheckin, tagVocabulary] = await Promise.all([
    getEntitlements(user.id),
    getTodaysCheckin(user.id),
    getCheckinTagVocabulary(user.id),
  ]);

  // Tag chips come from this user's own generated vocabulary — every user
  // gets them now, there's no free/paid split (see #113).
  const tags = tagVocabulary?.tags ?? [];

  // Regenerate off the render path: this page never waits on a model to draw
  // its chips. Whatever is cached renders now, a refresh runs after the
  // response, and the next visit picks it up. Gated on canUseLlm so an
  // out-of-credits user doesn't queue a call that can only throw, and errors
  // are swallowed — a missing vocabulary degrades to "no chips", never a
  // failed page render.
  if (entitlements.canUseLlm) {
    after(async () => {
      try {
        await refreshCheckinTagVocabulary(user.id);
      } catch (err) {
        console.error(
          `[you] check-in tag vocabulary refresh failed for ${user.id}`,
          err,
        );
      }
    });
  }

  return (
    <div className="flex flex-col">
      <PendingMessageRedirect />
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
              <BreadcrumbPage className="text-accent-foreground">
                You
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>{greeting}</PageIntro.Eyebrow>
          <PageIntro.Title>Hi, {firstName}</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 py-16">
        {/* /you is the entry point into the two main surfaces — sessions and
				    check-ins — not a page about either one in full: that's what
				    /you/sessions and /check-ins are for. Every user sees the same
				    content now (no free/paid split, see #113); `paid` props below
				    are hardcoded true rather than threaded through each child
				    component's teaser/full-content branching, which stays as
				    unreachable dead code pending a cleanup pass — tracked on the
				    gated-feature-removal map. */}
        <MoodNowPanel userId={user.id} paid={true} />

        <CheckinWidget
          todaysCheckin={
            todaysCheckin
              ? {
                  id: todaysCheckin.id,
                  rating: todaysCheckin.rating,
                  note: todaysCheckin.note ?? "",
                  tags: todaysCheckin.tags,
                }
              : null
          }
          tags={tags}
          paid={true}
          upgradeButton={
            <UpgradeButton returnPath="/you" className="self-start" />
          }
        />

        <SessionLeadIn userId={user.id} paid={true} />

        <CheckinsLeadIn userId={user.id} />
      </div>
    </div>
  );
}
