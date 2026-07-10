import { AsyncLocalStorage } from "node:async_hooks";

export type McpRequestContext = { userId: string };

export const requestContext = new AsyncLocalStorage<McpRequestContext>();
