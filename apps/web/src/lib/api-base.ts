import { env } from "cloudflare:workers"

export function getApiBase(): string {
  return env.PUBLIC_BASE_API_URL
    ?? import.meta.env.PUBLIC_BASE_API_URL
    ?? 'http://localhost:8787'
}
