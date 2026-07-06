import { env } from "cloudflare:workers"

export function getApiBase(): string {
  return (import.meta.env.PUBLIC_BASE_API_URL as string | undefined) ?? 'http://localhost:8787'
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (env.API) {
    return env.API.fetch(`https://internal${path}`, init)
  }
  return fetch(`${getApiBase()}${path}`, init)
}
