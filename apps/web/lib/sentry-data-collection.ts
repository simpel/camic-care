import type { init } from "@sentry/nextjs";

type DataCollection = NonNullable<NonNullable<Parameters<typeof init>[0]>["dataCollection"]>;

const IP_AND_USER_HEADERS = ["forwarded", "-ip", "remote-", "via", "-user"];

/**
 * What Sentry may attach to an event, shared by the client, server and edge
 * `Sentry.init` calls.
 *
 * Never drop this. Since SDK v11 an unset `dataCollection` means *collect*:
 * request/response bodies, cookies, user info, database query data and
 * GenAI inputs/outputs. In this app that is people's therapy conversations.
 * These values restore the restrictive v10 default (`sendDefaultPii: false`),
 * minus local variables, which v10 left on.
 */
export const sentryDataCollection: DataCollection = {
	userInfo: false,
	cookies: false,
	httpHeaders: {
		request: { deny: IP_AND_USER_HEADERS },
		response: { deny: IP_AND_USER_HEADERS },
	},
	httpBodies: [],
	urlQueryParams: { deny: IP_AND_USER_HEADERS },
	genAI: { inputs: false, outputs: false },
	databaseQueryData: false,
	queues: false,
	graphQL: { document: false, variables: false },
	stackFrameVariables: false,
};
