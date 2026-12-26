"use client";

import { createContext, useContext } from "react";

/** What a component in a reply can do, and where that reply stands. */
export type ReplyContextValue = {
	/** Whether this is the newest message and an answer can still be given. */
	live: boolean;
	/** What they said next, or undefined if this is the newest. */
	reply: string | undefined;
	send: (text: string) => void;
	startSession: (techniqueSlug: string) => void;
	/** The technique a session is being started on, while it is. */
	starting: string | null;
};

const ReplyContext = createContext<ReplyContextValue | null>(null);

export const ReplyProvider = ReplyContext.Provider;

export function useReply(): ReplyContextValue {
	const value = useContext(ReplyContext);
	if (!value) throw new Error("useReply needs a ReplyProvider");
	return value;
}
