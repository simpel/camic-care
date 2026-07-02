import { defineMiddleware } from 'astro:middleware'
import type { UserWithRole, SessionWithImpersonatedBy } from 'better-auth/plugins/admin'

const API_BASE = import.meta.env.PUBLIC_BASE_API_URL ?? 'http://localhost:8787'

type SessionResponse = { user: UserWithRole; session: SessionWithImpersonatedBy } | null

async function getSession(cookie: string): Promise<SessionResponse> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/get-session`, { headers: { cookie } })
    if (res.ok) return res.json()
  } catch {}
  return null
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  ctx.locals.user = null
  ctx.locals.session = null

  const path = ctx.url.pathname
  const isAdmin = path.startsWith('/admin')
  const isMe = path.startsWith('/me')

  if (!isAdmin && !isMe) return next()

  const cookie = ctx.request.headers.get('cookie') ?? ''
  const data = await getSession(cookie)

  if (!data?.user) return ctx.redirect('/login')
  if (!data.user.name) return ctx.redirect('/onboarding')

  if (isAdmin && data.user.role !== 'admin') return ctx.redirect('/not-authorized')

  ctx.locals.user = data.user
  ctx.locals.session = data.session
  return next()
})
