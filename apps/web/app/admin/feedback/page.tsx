import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { getFeedbacks } from "@repo/db/queries";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";

export const metadata = {
  title: "Admin - Feedback",
};

export default async function AdminFeedbackPage() {
  // The admin-session check and the feedback fetch are independent —
  // `getFeedbacks()` doesn't depend on the session at all — so they run
  // together; a non-admin visitor still triggers an unused fetch this way,
  // which is cheap and simpler than threading a cancellation through
  // Promise.all (same trade-off as `app/you/page.tsx`'s access gate).
  const [h, feedbacks] = await Promise.all([headers(), getFeedbacks()]);
  const session = await auth.api.getSession({ headers: h });
  if (!session || !isAdminSession(session)) {
    redirect("/");
  }

  return (
    <div className="flex flex-col">
      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Feedback</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>All Feedback</Section.Heading>
          <Section.Content>
            {feedbacks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No feedback yet.</p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {feedbacks.map((f) => (
                  <div key={f.id} className="p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div className="flex flex-col gap-1">
                        <span className="text-sm font-medium">
                          {f.profile?.name ?? f.profile?.email ?? "Unknown"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {f.createdAt.toLocaleString()}
                        </span>
                        <div className="flex gap-2 items-center mt-1">
                          {f.category && (
                            <Badge variant="outline" className="capitalize">
                              {f.category}
                            </Badge>
                          )}
                          {f.rating && (
                            <span className="text-lg">
                              {f.rating === 1 ? "😡" : f.rating === 2 ? "🙁" : f.rating === 3 ? "😐" : f.rating === 4 ? "🙂" : "😍"}
                            </span>
                          )}
                        </div>
                      </div>
                      {f.url && (
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-muted-foreground hover:underline"
                        >
                          {new URL(f.url).pathname}
                        </a>
                      )}
                    </div>
                    
                    <p className="text-sm whitespace-pre-wrap">{f.content}</p>
                    
                    {(f.userAgent || f.screenSize || f.device) && (
                      <div className="flex flex-col gap-1 bg-muted/50 p-2 rounded-md mt-2">
                        {f.device && (
                          <span className="text-xs text-muted-foreground font-mono">
                            Device: {f.device}
                          </span>
                        )}
                        {f.screenSize && (
                          <span className="text-xs text-muted-foreground font-mono">
                            Screen: {f.screenSize}
                          </span>
                        )}
                        {f.userAgent && (
                          <span className="text-xs text-muted-foreground font-mono truncate">
                            UA: {f.userAgent}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
