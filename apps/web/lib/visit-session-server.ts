import { cookies } from "next/headers";

import { IDLE_LIMIT_MS } from "./visit-session";

const LAST_ACTIVE_COOKIE = "camic-main-thread-active-at";

/** Server-side counterpart to `isNewVisit` — reads the same cookie from the
 * incoming request so a Server Component can render the correct initial
 * layout (centered greeting vs. scrolling transcript) without a client-only
 * correction pass. */
export async function isNewVisitServer(): Promise<boolean> {
	const store = await cookies();
	const last = Number(store.get(LAST_ACTIVE_COOKIE)?.value);
	return !last || Date.now() - last > IDLE_LIMIT_MS;
}
