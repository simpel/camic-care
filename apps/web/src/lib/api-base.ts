import { env } from "cloudflare:workers"

export function getApiBase(): string {
  // Prefer the runtime worker var (set in wrangler.jsonc `vars`); fall back to
  // the build-time value, then localhost for `astro dev`. Reading only
  // import.meta.env baked `localhost` into the deployed bundle.
  return (
    (env?.PUBLIC_BASE_API_URL as string | undefined) ??
    (import.meta.env.PUBLIC_BASE_API_URL as string | undefined) ??
    'http://localhost:8787'
  )
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (env.API) {
    return env.API.fetch(`https://internal${path}`, init)
  }
  return fetch(`${getApiBase()}${path}`, init)
}
