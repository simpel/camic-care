import { start } from "@camic/server";
import { app } from "./app.ts";

start("api", app, 3000);
