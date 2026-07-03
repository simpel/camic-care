import type { APIRoute } from 'astro'
import { getApiBase } from '@/lib/api-base'

export const ALL: APIRoute = async (ctx) => {
  const path = ctx.params.path ?? ''
  const res = await fetch(`${getApiBase(ctx.locals)}/api/auth/${path}`, {
    method: ctx.request.method,
    headers: ctx.request.headers,
    body: ctx.request.body ?? undefined,
  })
  return new Response(res.body, { status: res.status, headers: res.headers })
}
