import { app } from "./app.ts";
import { dev } from "./dev.ts";

app.route("/dev", dev);
await import("./server.ts");
