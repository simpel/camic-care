import { Inter } from "next/font/google";

/**
 * The app's single typeface, per `.design-system.md` ("Global Typeface:
 * Inter", no secondary or serif families).
 *
 * Shared rather than declared inline in the layout because `app/layout.tsx`
 * is not the only file that owns an `<html>` element: `app/global-error.tsx`
 * replaces the root layout when the layout itself throws, so it has to set up
 * the font itself. Declaring Inter twice would mean two font instances to
 * keep in sync — and the error page silently drifting to a fallback face is
 * exactly the kind of thing nobody notices until an outage.
 */
export const inter = Inter({
	subsets: ["latin"],
	weight: ["100", "200", "400", "500", "600", "700"],
	variable: "--font-sans",
});
