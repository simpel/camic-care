/**
 * Manual smoke test for `runGenerateText` — NOT run in CI.
 *
 * Requires:
 *   - AI_GATEWAY_API_KEY set (routes the model call through the Vercel AI Gateway)
 *   - DATABASE_URL set (points at a real Postgres with the Prisma schema applied)
 *   - A userId with enough BillingAccount.creditMilliBalance to cover the
 *     "chat" feature's resolved-preset credit estimate
 *     (`estimateMilliCreditsForResolution` in models.ts), otherwise
 *     reserveCredits will reject the call before any tokens are spent (see
 *     run-llm.ts).
 *
 * Usage:
 *   pnpm --filter @repo/ai exec tsx scripts/smoke.ts <userId>
 *
 * This makes a real network call and writes a real LlmUsage row — do not run
 * it against production data without knowing what you're doing.
 */
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import { runGenerateText } from "../src/run-llm";

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error("Usage: tsx scripts/smoke.ts <userId>");
    process.exit(1);
  }

  console.log("Entitlements before:", await getEntitlements(userId));

  const text = await runGenerateText({
    userId,
    feature: "chat",
    prompt: "Reply with a single short sentence confirming you received this.",
  });

  console.log("Model reply:", text);

  const profileId = await resolveProfileId(userId);
  const row = await prisma.llmUsage.findFirst({
    where: { profileId, feature: "chat" },
    orderBy: { createdAt: "desc" },
  });
  console.log("LlmUsage row created:", row);

  console.log("Entitlements after:", await getEntitlements(userId));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
