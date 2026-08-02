import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getCheckin } from "@repo/db/queries";
import { MAX_MOOD_RATING, formatTagLabel } from "@repo/db/constants";
import { getCheckinTagVocabulary } from "@repo/ai/insights";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckinDetailForm } from "../../../../src/features/check-in/id/checkin-detail-form";
import { SessionOfferCard } from "../../../../src/features/check-in/id/session-offer-card";

export const metadata: Metadata = privatePageMetadata({ title: "Check-in" });

/**
 * One check-in's detail: score, time, tags, and note, keyed directly by
 * MoodCheckin id (unlike the retired /you/checkin/[promptId], which was
 * keyed by the *email prompt* row). Reached from /check-ins' table, and
 * from the check-in-email score buttons via
 * app/api/checkin-prompts/click/route.ts. A session is *offered* below,
 * never entered — see docs/decisions/checkin-vs-session.md. Nothing here
 * calls an LLM.
 */
export default async function CheckinDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }
  const user = session.user;

  // IDOR guard is inside getCheckin itself (scoped to the caller's own
  // profileId), so an id belonging to another user's check-in comes back
  // as null rather than ever being read.
  const checkin = await getCheckin(user.id, id);
  if (!checkin) {
    notFound();
  }

  // Read-only here: the vocabulary is refreshed on /you, not on this page.
  const vocabulary = await getCheckinTagVocabulary(user.id);
  const tagVocabulary = vocabulary?.tags ?? [];

  const dateLabel = checkin.createdAt.toLocaleString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className="flex flex-col">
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
                render={<Link href="/you/check-ins" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Check-ins
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">
                {checkin.rating}/{MAX_MOOD_RATING}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Check-in</PageIntro.Eyebrow>
          <PageIntro.Title>
            {checkin.rating}/{MAX_MOOD_RATING}
          </PageIntro.Title>
          <PageIntro.Description>{dateLabel}</PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-8 px-4 py-16">
        <Card>
          <CardHeader>
            <CardDescription>Logged {dateLabel}</CardDescription>
            <CardTitle className="text-xl">
              {checkin.rating}/{MAX_MOOD_RATING}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {checkin.tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {checkin.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    {formatTagLabel(tag)}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-muted-foreground text-balance">
              {checkin.note || "No note added."}
            </p>
          </CardContent>
        </Card>

        <CheckinDetailForm
          checkinId={checkin.id}
          initialNote={checkin.note ?? ""}
          initialTags={checkin.tags}
          tagVocabulary={tagVocabulary}
        />

        <SessionOfferCard paid={true} returnPath={`/you/check-in/${id}`} />
      </div>
    </div>
  );
}
