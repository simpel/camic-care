import { defineMiddleware } from 'astro:middleware'

const API_BASE = import.meta.env.PUBLIC_BASE_API_URL ?? 'http://localhost:3001'

export const onRequest = defineMiddleware(async (ctx, next) => {
  if (!ctx.url.pathname.startsWith('/admin')) return next()

  const cookie = ctx.request.headers.get('cookie') ?? ''
  let session: { user?: { role?: string } } | null = null
  try {
    const res = await fetch(`${API_BASE}/auth/get-session`, {
      headers: { cookie },
    })
    if (res.ok) session = await res.json()
  } catch {
    // network error in dev — treat as unauthenticated
  }

  if (!session?.user) return ctx.redirect('/login')
  if (session.user.role !== 'admin') return ctx.redirect('/not-authorized')

  ctx.locals.user = session.user
  return next()
})
