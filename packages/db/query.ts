import { PrismaClient } from "./generated/prisma/index.js";

const prisma = new PrismaClient();

async function main() {
  const threads = await prisma.chatThread.findMany({
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 5 },
    },
    orderBy: { createdAt: "desc" },
    take: 2,
  });

  for (const t of threads) {
    console.log(`\n=== Thread: ${t.title || t.id} (Technique: ${t.technique?.name}) ===`);
    const msgs = [...t.messages].reverse();
    for (const m of msgs) {
      console.log(`[${m.role}] ${JSON.stringify(m.parts)}`);
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
