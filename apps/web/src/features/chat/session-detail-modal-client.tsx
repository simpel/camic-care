"use client";

import { useRouter } from "next/navigation";
import { SessionDetailModal, type SessionDetailModalData } from "./session-detail-modal";

/** Dismiss variants for `SessionDetailModal`'s two hosts: the intercepted
 * `(...)sessions/[slug]` modal has a real page underneath to go `back` to;
 * the hard-load fallback at `/sessions/[slug]` doesn't, so it dismisses by
 * navigating to the main thread instead. */
export function SessionDetailModalClient({
	data,
	dismiss,
}: {
	data: SessionDetailModalData;
	dismiss: { mode: "back" } | { mode: "push"; href: string };
}) {
	const router = useRouter();
	return (
		<SessionDetailModal
			data={data}
			onDismiss={() => (dismiss.mode === "back" ? router.back() : router.push(dismiss.href))}
		/>
	);
}
