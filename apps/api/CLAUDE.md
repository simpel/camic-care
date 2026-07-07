# API

Cloudflare Worker. All tool business logic lives here.

## Tool pattern

```typescript
// apps/api/src/tools/my-tool.ts
import { registry } from "./registry.js";
import { z } from "zod";

export const myTool = registry.tool({
  id: "my-tool",
  name: "My Tool",
  description: "One sentence.",
  schema: z.object({ input: z.string().describe("...") }),
  execute: async (input) => ({ success: true, message: "..." }),
});
```

Then import in `apps/api/src/index.ts`:
```typescript
import "./tools/my-tool.js";
```

## Database

Schema: `packages/db/src/schema.ts` — never edit generated files.

```bash
# 1. Edit packages/db/src/schema.ts
pnpm --filter @therapy/db db:generate        # generate migration
pnpm --filter @therapy/api db:migrate        # apply locally
pnpm --filter @therapy/api db:migrate:remote # apply to prod
```

**Never** hand-write migration SQL. **Never** edit `apps/api/migrations/` or `meta/` snapshots — regenerate instead.

### D1 migration caveat (one-time)

If wrangler fails on `0000_supreme_the_anarchist.sql` with "table already exists":
```bash
pnpm --filter @therapy/api db:query "INSERT INTO d1_migrations (name, applied_at) VALUES ('0000_supreme_the_anarchist.sql', datetime('now'))"
```
