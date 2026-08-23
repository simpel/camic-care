import { NextResponse } from "next/server";
import { getSessionTechniqueSummary } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * The facets a session surface draws about its technique — school, area,
 * duration, effort, tagline, what it's best for (see
 * `getSessionTechniqueSummary`).
 *
 * Only ever fetched for a session *reopened* from a start row in the main
 * thread: that row is a persisted message carrying the technique's slug and
 * nothing else, while both live start paths hand their surface the same
 * object straight off the response (`useSessionTechnique`).
 *
 * Read-only catalogue data — the same fields `/library/techniques/{slug}`
 * renders for anyone — and it records no usage, since drawing a header is not
 * using a technique. Gated on app access anyway: nothing else in the app
 * reads the catalogue over fetch, and an unauthenticated endpoint is a thing
 * to be maintained forever rather than a convenience.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const technique = await getSessionTechniqueSummary(slug);
  if (!technique) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json(technique);
}
