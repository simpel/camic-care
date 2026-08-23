import * as Sentry from "@sentry/nextjs";

const DSN =
	process.env.SENTRY_DSN ??
	"https://23e00f2aea0e531c4a3b358046cc446b@o4510713231310848.ingest.de.sentry.io/4511961960742992";

Sentry.init({
	dsn: DSN,

	tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
});
