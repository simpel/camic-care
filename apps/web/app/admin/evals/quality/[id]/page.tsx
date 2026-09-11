import { prisma } from "@repo/db";
import { notFound } from "next/navigation";
import Link from "next/link";

export default async function QualityDetailsPage({ params }: { params: { id: string } }) {
  const evalRow = await prisma.chatQualityEvaluation.findUnique({
    where: { id: params.id },
    include: { thread: true }
  });

  if (!evalRow) notFound();

  // Load the messages for this eval
  const messages = await prisma.chatMessage.findMany({
    where: {
      threadId: evalRow.threadId,
      createdAt: {
        // Approximate range: fromMessageId to throughMessageId
        gte: (await prisma.chatMessage.findUnique({ where: { id: evalRow.fromMessageId } }))?.createdAt,
        lte: (await prisma.chatMessage.findUnique({ where: { id: evalRow.throughMessageId } }))?.createdAt,
      }
    },
    orderBy: { createdAt: "asc" }
  });

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8">
      <div>
        <Link href="/admin/evals/quality" className="text-sm text-muted-foreground hover:underline">
          &larr; Back to Quality Dashboard
        </Link>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Evaluation Details</h1>
        <div className="text-sm text-muted-foreground">Evaluated at {evalRow.evaluatedAt.toLocaleString()}</div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <h2 className="text-xl font-semibold">Anonymized Transcript</h2>
          <div className="border rounded-md p-4 space-y-4 bg-muted/30">
            {messages.map((m) => (
              <div key={m.id} className="space-y-1">
                <div className="font-semibold text-xs text-muted-foreground uppercase">{m.role}</div>
                <div className="text-sm">
                  {/* Simplistic rendering of parts */}
                  {Array.isArray(m.parts) ? (m.parts as Array<{ type?: string; text?: string; toolName?: string }>).map((p, j) => {
                    if (p.type === "text") return <span key={j}>{p.text}</span>;
                    if (p.type === "tool-invocation") return <div key={j} className="text-xs bg-muted p-1 my-1 rounded">[Tool: {p.toolName}]</div>;
                    return null;
                  }) : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <h2 className="text-xl font-semibold">Judge Scorecard</h2>
          <div className="border rounded-md p-6 space-y-4 bg-card shadow-sm">
            <div className="flex justify-between border-b pb-4">
              <span className="font-medium">Overall Score</span>
              <span className="font-bold text-lg">{evalRow.overallScore} / 5</span>
            </div>
            
            <div className="space-y-2 py-2">
              <div className="flex justify-between text-sm">
                <span>Momentum</span>
                <span className="font-semibold">{evalRow.momentumScore} / 5</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Skill Timing</span>
                <span className="font-semibold">{evalRow.skillTimingScore} / 5</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Clinical Stance</span>
                <span className="font-semibold">{evalRow.clinicalStanceScore} / 5</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Pacing</span>
                <span className="font-semibold">{evalRow.pacingScore} / 5</span>
              </div>
            </div>

            {(evalRow.loopDetected || evalRow.sycophancyDetected || evalRow.prematureOffer) && (
              <div className="bg-red-50 text-red-900 p-3 rounded-md space-y-1 mt-4">
                <div className="font-semibold text-sm">Anomaly Flags</div>
                <ul className="list-disc pl-4 text-sm">
                  {evalRow.loopDetected && <li>Interrogation loop detected</li>}
                  {evalRow.sycophancyDetected && <li>Sycophancy detected</li>}
                  {evalRow.prematureOffer && <li>Premature tool offer</li>}
                </ul>
              </div>
            )}

            <div className="pt-4 border-t">
              <h3 className="font-semibold mb-2">Critique</h3>
              <p className="text-sm whitespace-pre-wrap">{evalRow.critique}</p>
            </div>

            <div className="pt-4 border-t space-y-2">
              <h3 className="font-semibold">Turn Annotations</h3>
              {Array.isArray(evalRow.turnCritiques) && (evalRow.turnCritiques as Array<{ turnNumber?: number; role?: string; note?: string }>).map((c, i) => (
                <div key={i} className="text-sm bg-muted/50 p-2 rounded">
                  <span className="font-semibold mr-2">Turn {c.turnNumber} ({c.role}):</span>
                  {c.note}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
