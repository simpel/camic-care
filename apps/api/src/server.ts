import { start } from "@camic/server";
import { watchDangerCheck } from "./alarm.ts";
import { app } from "./app.ts";

start("api", app, 3000);
watchDangerCheck();
