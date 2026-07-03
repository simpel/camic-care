import type { APIRoute } from 'astro'
import { getApiBase } from '@/lib/api-base'

const FORWARD_HEADERS = ['cookie', 'content-type', 'accept'] as const

export const ALL: APIRoute = async (ctx) => {
  const path = ctx.params.path ?? ''

  if (!/^[a-z0-9/_-]+$/i.test(path) || path.includes('..')) {
    return new Response('Not found', { status: 404 })
  }

  const headers = new Headers()
  for (const name of FORWARD_HEADERS) {
    const value = ctx.request.headers.get(name)
    if (value) headers.set(name, value)
  }

  const res = await fetch(`${getApiBase(ctx.locals)}/api/auth/${path}`, {
    method: ctx.request.method,
    headers,
    body: ctx.request.body ?? undefined,
  })
  return new Response(res.body, { status: res.status, headers: res.headers })
}
