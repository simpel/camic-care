import { start } from "@camic/server";
import { app } from "./app.ts";

start("mcp", app, 3021);
