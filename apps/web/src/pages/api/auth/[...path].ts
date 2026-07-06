import type { APIRoute } from 'astro'
import { env } from 'cloudflare:workers'
import { getApiBase } from '@/lib/api-base'

// Transparent reverse-proxy for Better Auth. Forwards the original request
// verbatim to the API and returns its response untouched, so Set-Cookie,
// Location and status pass through exactly as Better Auth emits them.
export const ALL: APIRoute = async (ctx) => {
  const path = ctx.params.path ?? ''
  if (!/^[a-z0-9/_-]+$/i.test(path) || path.includes('..')) {
    return new Response('Not found', { status: 404 })
  }

  const url = new URL(ctx.request.url)

  if (env.API) {
    const target = `https://internal${url.pathname}${url.search}`
    return env.API.fetch(new Request(target, ctx.request))
  }

  return fetch(`${getApiBase()}${url.pathname}${url.search}`, ctx.request)
}
