# Wayfinder Map: Interactive Exercises Library & Insights Integration

## Destination

A complete interactive Exercises library integrated across session chat (`@repo/ai`), client components (`@repo/ui`), database persistence (`packages/db`), and user insights analytics (`apps/web/app/insights`), enabling rich interactive treatment exercises that track distress reduction, cognitive reframing, and therapeutic progress over time.

## Notes

- **Domain**: CBT, DBT, ACT, Somatic, Trauma (CPT/WET/EMDR), MI, SFBT, IFS.
- **Relevant Skills**: `wayfinder`, `codebase-design`, `shadcn`.
- **Architectural Guidelines**: 
  - Follow monorepo rules (`@repo/db` queries, `@repo/ai` run-llm, `@repo/ui` Base UI primitives).
  - Ensure all database queries route through `@repo/db/queries`.
  - Use `@number-flow/react` for displaying numerical metric changes (e.g., pre/post SUDs distress drop).

## Decisions so far

- [#150: [Wayfinder Ticket 01] Exercise Domain Model & Database Schema](https://github.com/simpel/camic-health/issues/150) — Defined `Exercise`, `TechniqueExercise`, and `ExerciseSubmission` Prisma models hanging off `profileId`, added migration `20260810170000_add_exercise_models`, exported queries in `@repo/db/queries`, and added seed script for canonical exercises.

## Open Child Tickets

- [#151: [Wayfinder Ticket 02] Chat Tool & Vercel AI SDK Integration](https://github.com/simpel/camic-health/issues/151) *(Unblocked frontier ticket)*
- [#152: [Wayfinder Ticket 03] Core Exercise Component Library Architecture](https://github.com/simpel/camic-health/issues/152) *(Blocked by #151)*
- [#153: [Wayfinder Ticket 04] Insights & Clinical Analytics Integration](https://github.com/simpel/camic-health/issues/153) *(Unblocked frontier ticket)*
- [#154: [Wayfinder Ticket 05] Exercise History & Between-Session Independent Practice](https://github.com/simpel/camic-health/issues/154) *(Blocked by #152)*

## Not yet specified

- Secondary exercise suite expansion (PMR body map, Values card sort, Graded exposure ladder, DEAR MAN builder, Decisional balance matrix, IFS parts map, TIPP crisis card, Miracle question dial).
- Clinician/Admin analytics view for exercise usage patterns across schools and areas.

## Out of scope

- Real-time multi-user collaborative exercise editing (exercises are strictly single-patient self-service or patient-AI session guided).
- Exporting exercise records to external 3rd-party EHR systems via FHIR/HL7.
