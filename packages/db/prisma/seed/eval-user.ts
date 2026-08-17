import { prisma } from "../../src/index";
import { enrollSeededProfile, type SeedTier } from "./dev-users";

/**
 * Deterministic id for the chat-guardrails eval harness's dedicated test
 * account (evals/, `/admin/evals`) — set `EVAL_USER_ID` to this value in
 * every environment the harness runs against. Fixed rather than generated
 * so it's the same id in every environment this seed runs in, and so a
 * `.env`/Vercel env var pointing at it never goes stale across a reseed.
 */
export const EVAL_SEED_USER_ID = "eval-seed-user";

const EVAL_SEED_USER = {
  id: EVAL_SEED_USER_ID,
  email: "eval@local.test",
  name: "Eval Harness",
  role: "user" as const,
};

/**
 * Creates (or re-enrolls) the eval harness's own account — never a real
 * user's id, never used outside scripted eval turns. Safe to run in any
 * environment, including production: `user.upsert` only ever touches this
 * one fixed row, and `enrollSeededProfile` (shared with `./dev-users.ts`)
 * only tops the balance back up to its tier's allotment, the same
 * create-if-missing spirit as `seedModelPresets`.
 *
 * Enrolled onto the single most generous *active* `PriceTier` (highest
 * `credits`) rather than the free tier every real signup gets — this
 * account exists to run the same ~15-case, ~20-turn suite repeatedly
 * (including comparing models across several runs), which the free tier's
 * 20 credits/month would exhaust almost immediately. Falls back to no
 * subscription (a `BillingAccount` with zero credits, same degraded-but-
 * valid state `enrollSeededProfile` already handles) if the catalog hasn't
 * been synced yet — the eval route will simply report `usage_limit` until
 * it has.
 *
 * `intakeStatus: "complete"` is set on create — a fresh, never-onboarded
 * profile holds back feature tools (techniques_search, sessions_start,
 * billing_status, ...) behind the intake conversation
 * (`buildIntakeSystemPrompt`'s "Intake Steering & Scope Lock"), which is
 * exactly the wrong default for an account whose whole purpose is
 * exercising those tools every run — an eval case sees onboarding
 * questions instead of the behavior it's actually testing otherwise.
 */
export async function seedEvalUser(): Promise<string> {
  const tiers = await prisma.priceTier.findMany({
    where: { active: true },
    orderBy: { credits: "desc" },
  });
  const mostGenerousTier: SeedTier | null = tiers[0] ?? null;
  if (!mostGenerousTier) {
    console.warn(
      "[seed] no active PriceTier found — the eval user gets a BillingAccount but no " +
        "subscription or credits. Has the tier catalog been synced yet?",
    );
  }

  const createdUser = await prisma.user.upsert({
    where: { id: EVAL_SEED_USER.id },
    create: {
      id: EVAL_SEED_USER.id,
      email: EVAL_SEED_USER.email,
      name: EVAL_SEED_USER.name,
      role: EVAL_SEED_USER.role,
      emailVerified: true,
      profile: {
        create: {
          email: EVAL_SEED_USER.email,
          name: EVAL_SEED_USER.name,
          onboardedAt: new Date(),
          intakeStatus: "complete",
          intakeCompletedAt: new Date(),
        },
      },
    },
    update: {
      email: EVAL_SEED_USER.email,
      name: EVAL_SEED_USER.name,
      role: EVAL_SEED_USER.role,
      emailVerified: true,
    },
  });

  await enrollSeededProfile(createdUser.id, createdUser.profileId, mostGenerousTier);

  console.log(`Seeded eval user "${createdUser.id}" (${mostGenerousTier?.name ?? "no tier"}).`);
  return createdUser.id;
}
