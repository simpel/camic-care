import { env } from "cloudflare:workers"

function resolveBase(): string {
  return (
    (env?.PUBLIC_BASE_API_URL as string | undefined) ??
    (import.meta.env.PUBLIC_BASE_API_URL as string | undefined) ??
    'http://localhost:8787'
  )
}

type ApiRequest = { path: string; request?: RequestInit }

/** Server-side API client. Uses the CF service binding when available. */
export async function apiServerFetch({ path, request }: ApiRequest): Promise<Response> {
  if (env.API) {
    return env.API.fetch(`https://internal${path}`, request)
  }
  return fetch(`${resolveBase()}${path}`, request)
}

/** Client-side API client. Always uses the public base URL. */
export async function apiClientFetch({ path, request }: ApiRequest): Promise<Response> {
  return fetch(`${resolveBase()}${path}`, request)
}

/** Public base URL — for browser-side links and inline scripts only. Not for fetches; use apiServerFetch/apiClientFetch. */
export function getPublicBaseUrl(): string {
  return resolveBase()
}
