import { prisma } from "@camic/db";
import { PEOPLE } from "./people.ts";
import { seed } from "./seed.ts";

await seed();
await prisma.$disconnect();
console.log(`Made ${Object.values(PEOPLE).map((p) => p.name).join(", ")}. Sign in as them in a debug build of the iPhone app.`);
