// Creates (or re-enrolls) the chat-guardrails eval harness's dedicated test
// account against whatever DATABASE_URL is set — safe in any environment,
// including production, the same way scripts/seed-model-presets.ts is:
// seedEvalUser() only ever touches its own one fixed user id and only tops
// its credit balance back up to its tier's allotment. See
// prisma/seed/eval-user.ts's doc comment.
//
// Usage: DATABASE_URL="<target>" pnpm --filter @repo/db exec tsx scripts/seed-eval-user.ts
//
// Set EVAL_USER_ID in that environment to the id this prints (EVAL_SEED_USER_ID,
// currently "eval-seed-user") once it's run.

import "dotenv/config";
import { seedEvalUser } from "../prisma/seed/eval-user";

async function main() {
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";
  console.log(`Seeding eval user into ${target}…`);
  const userId = await seedEvalUser();
  console.log(`Done. Set EVAL_USER_ID=${userId} in this environment.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
