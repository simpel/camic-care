# mcp-tools

MCP tool registrations. No business logic — calls the API.

## Adding a tool

```typescript
// src/tools/my-tool.ts
import { server } from "../index.js";
import { apiClient } from "../client.js";

export function registerMyTool() {
  server.tool("my-tool", "One sentence.", { input: { type: "string" } }, async (args) => {
    return apiClient.post("/tools/my-tool", args);
  });
}
```

Register in `src/index.ts`:
```typescript
import { registerMyTool } from "./tools/my-tool.js";
registerMyTool();
```
