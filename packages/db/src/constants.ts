// Standalone, Prisma-free constants — safe to import from client components.
// Anything in `./index` or `./queries` constructs a PrismaClient (Node-only
// `pg` driver: fs/net/tls/dns) at module load, so a "use client" component
// must never import from those, even for a plain numeric constant. This file
// has no such import, so it can be shared by both server and client code.

export const MIN_MOOD_RATING = 1;
export const MAX_MOOD_RATING = 10;
