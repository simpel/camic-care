/**
 * Post-login redirect handling shared by the sign-in page and the authed
 * layouts/pages that bounce unauthenticated visitors to it.
 *
 * The `redirect` value ultimately comes from the URL, so it is
 * attacker-controllable — everything here exists to guarantee we only ever
 * navigate to a same-origin, absolute in-app path and never an open redirect.
 */

/** Header set by `proxy.ts` so server components can read the current path. */
export const PATHNAME_HEADER = "x-pathname";

/**
 * Returns `path` only if it's a safe internal destination: an absolute path
 * on our own origin. Rejects protocol-relative (`//evil.com`), backslash
 * tricks (`/\evil.com`), and anything with a scheme — all of which browsers
 * would treat as a cross-origin navigation.
 */
export function safeRedirectPath(path: string | null | undefined): string | null {
  if (!path) return null;
  if (!path.startsWith("/")) return null;
  if (path.startsWith("//") || path.startsWith("/\\")) return null;
  return path;
}

/**
 * Build the sign-in URL an authed page should redirect to, preserving where
 * the user was headed so we can return them there after login.
 */
export function signInUrl(pathname: string | null | undefined): string {
  const safe = safeRedirectPath(pathname);
  return safe ? `/sign-in?redirect=${encodeURIComponent(safe)}` : "/sign-in";
}
