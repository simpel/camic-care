import * as Sentry from "@sentry/nextjs";
import { sentryDataCollection } from "@/lib/sentry-data-collection";

// Server DSN — not the client bundle, but still not a secret (a DSN only
// accepts events, it can't read anything back). Same fallback rationale as
// instrumentation-client.ts.
const DSN =
	process.env.SENTRY_DSN ??
	"https://23e00f2aea0e531c4a3b358046cc446b@o4510713231310848.ingest.de.sentry.io/4511961960742992";

Sentry.init({
	dsn: DSN,
	dataCollection: sentryDataCollection,

	tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

	// Deliberately not `includeLocalVariables: true` (the SDK's usual
	// recommendation): a crash inside chat/insights code could have
	// unredacted therapy content sitting in local scope, and this app's own
	// rule is that content like that never leaves the server unredacted
	// (packages/ai/AGENTS.md). `dataCollection` above is locked down for the
	// same reason.
});
