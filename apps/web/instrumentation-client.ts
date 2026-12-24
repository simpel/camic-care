import * as Sentry from "@sentry/nextjs";
import { sentryDataCollection } from "@/lib/sentry-data-collection";

// Public by design — this ships in the client bundle, so it isn't a secret.
// Falls back to the "camic" (camic-health org) project's DSN when the env
// var isn't set, so Sentry works out of the box in every environment.
const DSN =
	process.env.NEXT_PUBLIC_SENTRY_DSN ??
	"https://23e00f2aea0e531c4a3b358046cc446b@o4510713231310848.ingest.de.sentry.io/4511961960742992";

Sentry.init({
	dsn: DSN,
	dataCollection: sentryDataCollection,

	// 100% in dev, 10% in production.
	tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
});

// Hook into App Router navigation transitions.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
