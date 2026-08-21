import { prisma } from "../../src/index";

/**
 * Ensures the single `SuggestionPolicy` row exists.
 *
 * **Create-if-missing, never overwrite** — the same stance as
 * `seedModelPresets`, and deliberately not `seedTechniques`'
 * revert-to-canonical one. A technique's copy is content: re-running its seed
 * is *meant* to undo an admin's content edit. This row is tuning, set from
 * `/admin/suggestions` by watching what the gate actually does to real
 * conversations — resetting someone's threshold back to the code defaults on
 * every redeploy would silently undo that work, and the symptom (offers
 * suddenly firing more or less often) would be nowhere near the cause.
 *
 * The `20260822100000_technique_retrieval` migration inserts the same row, for
 * the same reason `seedModelPresets` duplicates the preset bootstrap: the gate
 * must have a policy to read on the first request after a deploy, before any
 * seed has run. This module exists so the baseline can be re-established on
 * demand against a database where the row was deleted.
 *
 * Every default lives in `schema.prisma`, not here — there is no second place
 * for them to drift out of sync.
 */
export async function seedSuggestionPolicy(): Promise<void> {
  const existing = await prisma.suggestionPolicy.findUnique({
    where: { id: "default" },
    select: { id: true, version: true },
  });

  if (existing) {
    console.log(
      `Suggestion policy already present (version ${existing.version}), leaving it untouched.`,
    );
    return;
  }

  const created = await prisma.suggestionPolicy.create({ data: { id: "default" } });
  console.log(
    `Seeded suggestion policy: persistence>=${created.minPersistence}, ` +
      `qualifyingTurns>=${created.minQualifyingTurns}, diversity>=${created.minDiversity}, ` +
      `proactive floor ${created.proactiveTierFloor}.`,
  );
}
