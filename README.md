# therapy

An MCP server that exposes a catalogue of tools to AI assistants.

## Structure

```
apps/api   — Hono API server, the tool catalogue
apps/mcp   — MCP stdio server (calls the API)
apps/web   — Vite + React landing page
packages/shared — Shared TypeScript types
```

## Getting started

```bash
pnpm install
pnpm turbo run build
```

### Run the API

```bash
pnpm --filter @therapy/api dev
# → http://localhost:3001
```

### Connect to Claude Desktop

1. Build the MCP server:
   ```bash
   pnpm --filter @therapy/mcp build
   ```

2. Add the following to your Claude Desktop config:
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

3. Restart Claude Desktop. The `hello-world` tool will appear in the tool picker.

> The `API_BASE_URL` env var controls where the MCP server sends tool calls. The API must be running before Claude invokes a tool.

## Adding a new tool

1. `apps/api/src/tools/my-tool.ts` — define and register with `registry`
2. Add `import "./tools/my-tool.js"` to `apps/api/src/index.ts`
3. `apps/mcp/src/tools/my-tool.ts` — register with `server.tool(...)`, call the API
4. Add `registerMyTool(server)` to `apps/mcp/src/index.ts`
5. Rebuild and restart Claude Desktop
