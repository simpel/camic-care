import { cache } from "react";
import { resolveProfileId } from "@repo/db/queries";

/**
 * `resolveProfileId` wrapped in React's per-request `cache()` — the default
 * way to get the acting user's `profileId` on the request path.
 *
 * The underlying query is a `user.findUnique` selecting one column, and the
 * mapping is immutable for the life of a `User` row, so resolving it more than
 * once per request is pure waste. It was being resolved three or four times on
 * an authed page render — the access gate, the header's account data, and
 * whatever the page itself needed — because the query layer exposes it as a
 * plain async function with nothing to dedupe against.
 *
 * Deliberately wrapped here in `apps/web` rather than inside
 * `@repo/db/queries`: that package is also imported by the seed scripts, the
 * cron paths, and the MCP server, none of which run inside a React request
 * scope, and `cache()` there would be a no-op that misleadingly looked like
 * memoization. See [[getCachedSession]] in `lib/auth.tsx` for the same pattern
 * applied to the session.
 */
export const getCachedProfileId = cache(resolveProfileId);
