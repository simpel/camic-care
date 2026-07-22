/**
 * One-off backfill for the `slug` column added to ChatThread and
 * ConversationSummary (/you/sessions/{slug} URLs) — NOT run in CI.
 *
 * Every row created after the migration gets its slug set at creation time
 * (see @repo/db/queries `saveConversationSummary`/`saveThreadSummary`, and
 * apps/web/app/api/chat/route.ts). This script only needs to run once,
 * against rows that existed before the migration.
 *
 * Usage:
 *   pnpm --filter @repo/db exec tsx scripts/backfill-slugs.ts
 */
import { prisma } from "../src/index";
import { buildSessionSlug } from "../src/slug";

const UNTITLED_CHAT_TITLE = "Untitled conversation";

async function main() {
  const threads = await prisma.chatThread.findMany({
    where: { slug: null, title: { not: null } },
    select: { id: true, title: true },
  });
  for (const thread of threads) {
    await prisma.chatThread.update({
      where: { id: thread.id },
      data: { slug: buildSessionSlug(thread.title ?? UNTITLED_CHAT_TITLE, thread.id) },
    });
  }
  console.log(`Backfilled ${threads.length} chat thread slug(s).`);

  const summaries = await prisma.conversationSummary.findMany({
    where: { slug: null },
    select: { id: true, title: true },
  });
  for (const summary of summaries) {
    await prisma.conversationSummary.update({
      where: { id: summary.id },
      data: { slug: buildSessionSlug(summary.title, summary.id) },
    });
  }
  console.log(`Backfilled ${summaries.length} conversation summary slug(s).`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
