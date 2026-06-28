# Therapy

An MCP server that exposes a catalogue of therapeutic techniques and tools to AI assistants. Designed for Claude integration via MCP or as a standalone API.

## Prerequisites

- **Node.js** 22+
- **pnpm** 10+

## Project Structure

This is a monorepo managed by Turbo with the following apps:

- **`apps/api`** — Hono API server; defines and serves the tool catalogue
- **`apps/mcp`** — MCP stdio server; wraps the API for Claude Desktop integration
- **`apps/web`** — Astro + React landing page with admin dashboard for analytics and tool management
- **`packages/shared`** — Shared TypeScript types and utilities

## Quick Start

### Install dependencies

```bash
pnpm install
```

### Run all apps in development

```bash
pnpm dev
# API runs on http://localhost:3001
# Web runs on http://localhost:3000
```

### Run individual apps

**API only:**
```bash
pnpm --filter @therapy/api dev
# → http://localhost:3001
```

**Web only:**
```bash
pnpm --filter @therapy/web dev
# → http://localhost:3000
```

**MCP server (build only):**
```bash
pnpm --filter @therapy/mcp build
# Output: apps/mcp/dist/index.js
```

### Build all apps

```bash
pnpm build
```

## Connect to Claude Desktop

1. Start the API server:
   ```bash
   pnpm --filter @therapy/api dev
   ```

2. Build the MCP server:
   ```bash
   pnpm --filter @therapy/mcp build
   ```

3. Add to your Claude Desktop configuration:
   - **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

   ```json
   {
     "mcpServers": {
       "therapy": {
         "command": "node",
         "args": ["/absolute/path/to/therapy/apps/mcp/dist/index.js"],
         "env": {
           "API_BASE_URL": "http://localhost:3001"
         }
       }
     }
   }
   ```

4. Restart Claude Desktop. The therapy tools will appear in the tool picker.

## Available Tools

The server exposes therapeutic techniques including:
- Behavioral activation
- Body scan
- Empty chair technique
- Free association
- Grounding techniques
- Miracle question
- Progress check-in
- Radical acceptance
- Reframing
- Systematic desensitization
- Values clarification
- Therapy orchestrator
- And more...

## Adding a New Tool

### 1. Define the tool in the API

Create `apps/api/src/tools/my-tool.ts`:
```typescript
import { registry } from "./registry.js";

export const myTool = registry.tool({
  id: "my-tool",
  name: "My Tool",
  description: "What the tool does",
  schema: z.object({
    // input parameters
  }),
  execute: async (input) => {
    // implementation
  },
});
```

Then add to `apps/api/src/index.ts`:
```typescript
import "./tools/my-tool.js";
```

### 2. Register in the MCP server

Create `apps/mcp/src/tools/my-tool.ts`:
```typescript
import { server } from "../index.js";
import { apiClient } from "../client.js";

export function registerMyTool() {
  server.tool("my-tool", "What the tool does", {
    // schema
  }, async (input) => {
    return await apiClient.post("/tools/my-tool", input);
  });
}
```

Then add to `apps/mcp/src/index.ts`:
```typescript
import { registerMyTool } from "./tools/my-tool.js";
registerMyTool();
```

### 3. Document on the web landing page

See `CLAUDE.md` for web documentation requirements.

### 4. Rebuild and test

```bash
pnpm build
# Restart Claude Desktop
```

## Architecture

The three-app split provides clear separation of concerns:

- **API** is the single source of truth for tool implementations and can be consumed by any client
- **MCP** adapts the API to Claude's MCP protocol without business logic duplication
- **Web** provides a public landing page and administrative dashboard without modifying the core API

The `API_BASE_URL` environment variable controls where the MCP server sends requests, allowing flexible deployment strategies (local dev, remote API, etc).
