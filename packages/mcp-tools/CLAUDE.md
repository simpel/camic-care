# mcp-tools

MCP tool registrations. No business logic — calls the API.

Each code-based tool has a **contract** in `@therapy/shared`
(`packages/shared/src/tool-contracts/<name>.ts`) holding its `id`, `name`,
`description`, and Zod `schema`. The wrapper here and the API handler both import
that contract — it is the single source of truth. Never redeclare the id,
description, or input schema inline.

## Adding a tool

```typescript
// src/tools/my-tool.ts
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { myToolContract } from "@therapy/shared";
import { buildHeaders, buildAuthRequiredMessage, withDeliveryGuidance, type ApiFetch, type IdentityOptions } from "../client.js";

export function registerMyTool(
  server: McpServer,
  apiFetch: ApiFetch,
  identity?: IdentityOptions
): void {
  server.tool(
    myToolContract.id,
    withDeliveryGuidance(myToolContract.description),
    myToolContract.schema.shape,
    async (args) => {
      const response = await apiFetch(`/tools/${myToolContract.id}/invoke`, {
        method: "POST",
        headers: buildHeaders(identity),
        body: JSON.stringify({ args }),
      });
      // ...map response -> MCP content; use buildAuthRequiredMessage(myToolContract.name, ...) on 401
    }
  );
}
```

Register in `src/index.ts`:
```typescript
import { registerMyTool } from "./tools/my-tool.js";
registerMyTool(server, apiFetch, identity);
```

The API handler (`apps/api/src/tools/my-tool.ts`) validates the same input with
`myToolContract.schema.safeParse(request.args)`.
