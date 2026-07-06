import { defineMiddleware } from 'astro:middleware'
import type { UserWithRole, SessionWithImpersonatedBy } from 'better-auth/plugins/admin'
import { getApiBase } from '@/lib/api-base'

type SessionResponse = { user: UserWithRole; session: SessionWithImpersonatedBy } | null

async function getSession(cookie: string, apiBase: string): Promise<SessionResponse> {
  try {
    const res = await fetch(`${apiBase}/api/auth/get-session`, { headers: { cookie } })
    if (res.ok) return res.json()
  } catch {}
  return null
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  ctx.locals.user = null
  ctx.locals.session = null

  const path = ctx.url.pathname
  const isAdmin = path.startsWith('/admin')
  const isProtected = isAdmin || path.startsWith('/me') || path === '/home' || path === '/onboarding'
  if (!isProtected) return next()

  const cookie = ctx.request.headers.get('cookie') ?? ''
  const data = await getSession(cookie, getApiBase())

  if (!data?.user) return ctx.redirect('/login')

  if (path === '/onboarding') {
    if (data.user.name) return ctx.redirect('/home')
    ctx.locals.user = data.user
    ctx.locals.session = data.session
    return next()
  }

  if (!data.user.name) return ctx.redirect('/onboarding')

  if (isAdmin && data.user.role !== 'admin') return ctx.redirect('/not-authorized')

  ctx.locals.user = data.user
  ctx.locals.session = data.session
  return next()
})
