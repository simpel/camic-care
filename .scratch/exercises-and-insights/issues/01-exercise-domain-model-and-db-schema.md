# Ticket 01: Exercise Domain Model & Database Schema

Type: task
Status: resolved
Blocked by: none

## Question

How should `Exercise`, `TechniqueExercise`, and `ExerciseSubmission` schema models be structured in Prisma (`packages/db`), supporting polymorphic exercise payloads, versioning, and thread/session relations without migration collisions, while enforcing `profileId` ownership and exporting data access helpers under `@repo/db/queries`?

## Resolution

The Exercise domain model, schema migration, data access layer, and seed definitions have been established in `@repo/db`.

1. **Prisma Models**: `Exercise`, `TechniqueExercise`, `ExerciseSubmission` hanging off `profileId` in `packages/db/prisma/schema.prisma`.
2. **Migration**: `packages/db/prisma/migrations/20260810170000_add_exercise_models/migration.sql`.
3. **Data Access Queries**: `packages/db/src/queries/exercises.ts` exported in `@repo/db/queries`.
4. **Seed Definitions**: `packages/db/prisma/seed/exercises.ts`.
