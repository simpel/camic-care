import { env } from "cloudflare:workers"

function resolveBase(): string {
  // Prefer the runtime worker var (set in wrangler.jsonc `vars`); fall back to
  // the build-time value, then localhost for `astro dev`.
  return (
    (env?.PUBLIC_BASE_API_URL as string | undefined) ??
    (import.meta.env.PUBLIC_BASE_API_URL as string | undefined) ??
    'http://localhost:8787'
  )
}

/** Server-side API client. Uses the CF service binding when available. */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (env.API) {
    return env.API.fetch(`https://internal${path}`, init)
  }
  return fetch(`${resolveBase()}${path}`, init)
}

/** Public base URL for browser-side code (links, client scripts). Not for server fetches — use apiFetch instead. */
export function getPublicBaseUrl(): string {
  return resolveBase()
}
