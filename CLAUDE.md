# Therapy — Development Guidelines

## Project Overview

**Therapy** is a monorepo containing three distinct applications:

- **API** — Core service that defines and executes all therapeutic tools
- **MCP** — Protocol adapter that exposes the API as an MCP server for Claude Desktop
- **Web** — Public landing page and admin dashboard (Astro + React)

## Development Workflow

### Running the project

```bash
# Install once
pnpm install

# Run all apps in parallel
pnpm dev

# Or run individual apps
pnpm --filter @therapy/api dev
pnpm --filter @therapy/web dev
```

### Type checking

```bash
pnpm typecheck
```

### Building for production

```bash
pnpm build
```

## Adding a New Tool

Tools are defined once in the API and automatically exposed via MCP and the web dashboard. Follow these three steps:

### Step 1: Create the API tool

Create `apps/api/src/tools/my-tool.ts`:

```typescript
import { registry } from "./registry.js";
import { z } from "zod";

export const myTool = registry.tool({
  id: "my-tool",
  name: "My Tool",
  description: "One sentence describing what the tool does",
  schema: z.object({
    input: z.string().describe("Description of input"),
  }),
  execute: async (input) => {
    // Implement the tool logic here
    return {
      success: true,
      message: "Result of executing the tool",
    };
  },
});
```

Then add the import to `apps/api/src/index.ts`:

```typescript
import "./tools/my-tool.js";
```

### Step 2: Register the tool in MCP

Create `apps/mcp/src/tools/my-tool.ts`:

```typescript
import { server } from "../index.js";
import { apiClient } from "../client.js";

export function registerMyTool() {
  server.tool(
    "my-tool",
    "One sentence describing what the tool does",
    {
      input: {
        type: "string",
        description: "Description of input",
      },
    },
    async (input) => {
      const result = await apiClient.post("/tools/my-tool", {
        input: input.input,
      });
      return result;
    }
  );
}
```

Then call it in `apps/mcp/src/index.ts`:

```typescript
import { registerMyTool } from "./tools/my-tool.js";

// In the server initialization:
registerMyTool();
```

### Step 3: Document on the web

Add the tool to the tools catalogue shown on the landing page. The web app discovers tools from the API, so update `apps/web/src/pages/index.astro` or the relevant component to ensure the tool appears in:

- The tools grid on the home page
- The admin tools management section

Each tool entry should include:
- **id** — kebab-case identifier matching the tool's registered name
- **name** — human-readable display name
- **description** — one sentence describing what the tool does
- **examplePrompt** — a concrete example prompt users can copy-paste to try the tool

Example:

```typescript
{
  id: "my-tool",
  name: "My Tool",
  description: "Helps users accomplish X by doing Y.",
  examplePrompt: "Use my tool to demonstrate its capabilities",
}
```

The tools section is the primary discovery surface for users, so every tool must be documented before shipping.

## Architecture Principles

### Why three apps?

Each app has a single responsibility:

1. **API** is the source of truth — all business logic lives here. Clients can call it directly without understanding MCP or the web UI.

2. **MCP** is a protocol adapter — it translates between Claude's MCP protocol and the API. No tool logic lives here; it only routes calls to the API.

3. **Web** is a public interface — it documents, discovers, and demonstrates tools. It can be deployed independently without affecting the API or MCP.

This separation ensures:
- Tools are implemented once and reused by multiple clients
- Each app can be deployed, scaled, and versioned independently
- No protocol-specific code leaks into the business logic layer

### Environment variables

- `API_BASE_URL` — The API endpoint the MCP server calls (default: `http://localhost:3001`). Used when connecting Claude Desktop to a running API instance.

## UI & Design

See `.design-system.md` for typography, color, spacing, component conventions, and admin UI edit patterns. All frontend work must follow these guidelines.

## Database & Migrations

- **Drizzle is the single source of truth.** The schema lives in `packages/db/src/schema.ts`. All schema changes start there.
- **Never hand-write migration SQL.** Generate migrations with Drizzle: edit `schema.ts`, then run `pnpm --filter @therapy/db db:generate` (drizzle-kit). Commit the generated file in `apps/api/migrations/` together with its `meta/` snapshot.
- **Never manually edit** generated migration files or the `meta/` snapshot — regenerate instead. Hand edits desync the snapshot and cause drift (e.g. a stale table silently skipped by `CREATE TABLE IF NOT EXISTS`).
- Apply migrations with `wrangler d1 migrations apply` (see `apps/api` scripts `db:migrate` / `db:migrate:remote`); CI applies them on deploy. Do not run raw DDL against prod.
- All DB access goes through the Drizzle client (`getDb`) — no raw D1 `.prepare()`/SQL in app code.

### Migration workflow (step by step)

```bash
# 1. Edit the schema
#    packages/db/src/schema.ts

# 2. Generate the migration file
pnpm --filter @therapy/db db:generate

# 3. Apply locally
pnpm --filter @therapy/api db:migrate

# 4. Apply to production
pnpm --filter @therapy/api db:migrate:remote
```

### Local D1 migration tracking caveat

The local D1 database tracks applied migrations in a `d1_migrations` table. The Drizzle-generated baseline migration (`0000_supreme_the_anarchist.sql`) was not in this table because the local DB was bootstrapped manually before Drizzle was introduced. If wrangler tries to apply `0000` and fails with `table already exists`, mark it as applied manually:

```bash
pnpm --filter @therapy/api db:query "INSERT INTO d1_migrations (name, applied_at) VALUES ('0000_supreme_the_anarchist.sql', datetime('now'))"
```

Then re-run `db:migrate`. This is a one-time fix — all future migrations will be tracked automatically.

## Code Style

- Use TypeScript throughout; avoid `any`
- Prefer descriptive variable names over comments
- Keep functions small and focused
- Use Zod for runtime validation of tool inputs
- Use shadcn components at all times
- Default to use /Users/joel.sanden/Code/privat/therapy/apps/web/src/components/ui/data-table.tsx for tables.
- No console.logs in production code; use structured logging if needed
- **Never modify shadcn components** — components in `apps/web/src/components/ui/` are vendored from shadcn/ui. Create wrapper components instead if customization is needed.

## Testing

Currently there is no test suite. When adding tests:
- Unit tests for tool execution logic
- Integration tests for API endpoints
- E2E tests for the web UI flows

## Deployment

- **API**: Runs on port 8787; can be deployed to any Node.js host
- **Web**: Builds to static HTML with Astro; can be deployed to CDN or static hosting
- **MCP**: Builds to a single `dist/index.js` file; add the path to Claude Desktop config. Runs on port 8791 during development.

See README.md for detailed deployment instructions.
