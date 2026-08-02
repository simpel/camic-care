import Link from "next/link";
import { headers } from "next/headers";
import { WordMark } from "@repo/ui/components/word-mark";
import { APP_NAME } from "@/lib/app-name";
import { auth } from "@/lib/auth";
import { AccountMenu } from "./account-menu";

/**
 * The slim, persistent top bar for the signed-in app (#104): wordmark +
 * account menu (settings, billing, sign out), nothing else. Everything the
 * old `HeaderNav` drawer carried — Sessions/Check-ins/Insights links, admin
 * shortcuts, recents, "New session" — is chat-triggered now, not nav-linked
 * (see issue #94). Mounted once in `app/you/layout.tsx`, so it sits outside
 * the chat stream and never scrolls away mid-conversation.
 *
 * Renders nothing for a missing session — the individual /you/* pages own
 * the actual sign-in redirect, this just avoids rendering account UI with no
 * account to show.
 */
export async function TopBar() {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) return null;

	const user = session.user;

	return (
		<header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
			<Link href="/you/session">
				<WordMark className="text-base">{APP_NAME}</WordMark>
			</Link>
			<AccountMenu
				name={user.name || user.email}
				email={user.email}
				image={user.image ?? null}
				side="bottom"
				align="end"
			/>
		</header>
	);
}
