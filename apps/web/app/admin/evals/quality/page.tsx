import { getAdminQualityMetrics, listQualityEvaluations } from "@repo/db/queries";
import Link from "next/link";

export default async function QualityDashboardPage({
  searchParams,
}: {
  searchParams: { minScore?: string; loopOnly?: string };
}) {
  const metrics = await getAdminQualityMetrics(30);
  const minScore = searchParams.minScore ? parseInt(searchParams.minScore) : undefined;
  const loopOnly = searchParams.loopOnly === "true";
  const evals = await listQualityEvaluations({ limit: 50, offset: 0, minScore, loopOnly });

  return (
    <div className="p-8 space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Chat Quality Evaluation Dashboard</h1>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border bg-card text-card-foreground shadow p-6">
          <div className="text-sm font-medium text-muted-foreground">Average Quality (30d)</div>
          <div className="text-2xl font-bold">{metrics.averageQuality.toFixed(2)} / 5</div>
        </div>
        <div className="rounded-xl border bg-card text-card-foreground shadow p-6">
          <div className="text-sm font-medium text-muted-foreground">Loop Rate</div>
          <div className="text-2xl font-bold">{(metrics.loopRate * 100).toFixed(1)}%</div>
        </div>
        <div className="rounded-xl border bg-card text-card-foreground shadow p-6">
          <div className="text-sm font-medium text-muted-foreground">Skill Timing (≥4)</div>
          <div className="text-2xl font-bold">{(metrics.skillTimingRate * 100).toFixed(1)}%</div>
        </div>
        <div className="rounded-xl border bg-card text-card-foreground shadow p-6">
          <div className="text-sm font-medium text-muted-foreground">Sycophancy Rate</div>
          <div className="text-2xl font-bold">{(metrics.sycophancyRate * 100).toFixed(1)}%</div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Recent Evaluations</h2>
        
        <div className="flex space-x-2">
          <Link href="/admin/evals/quality" className="text-sm text-blue-500 hover:underline">All</Link>
          <Link href="/admin/evals/quality?loopOnly=true" className="text-sm text-blue-500 hover:underline">Loops Only</Link>
          <Link href="/admin/evals/quality?minScore=3" className="text-sm text-blue-500 hover:underline">≥ 3 Score</Link>
        </div>

        <div className="border rounded-md">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Score</th>
                <th className="px-4 py-2 font-medium">Flags</th>
                <th className="px-4 py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {evals.map(ev => (
                <tr key={ev.id} className="border-t">
                  <td className="px-4 py-2">{ev.evaluatedAt.toLocaleDateString()}</td>
                  <td className="px-4 py-2 font-semibold">{ev.overallScore} / 5</td>
                  <td className="px-4 py-2">
                    <div className="flex gap-2">
                      {ev.loopDetected && <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-xs">Loop</span>}
                      {ev.sycophancyDetected && <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-xs">Sycophancy</span>}
                      {ev.prematureOffer && <span className="bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded text-xs">Premature</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <Link href={`/admin/evals/quality/${ev.id}`} className="text-blue-600 hover:underline">
                      View Details
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
