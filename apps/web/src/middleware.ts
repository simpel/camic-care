import { defineMiddleware } from 'astro:middleware'
import type { UserWithRole, SessionWithImpersonatedBy } from 'better-auth/plugins/admin'
import { apiServerFetch } from '@/lib/api-base'

type SessionResponse = { user: UserWithRole; session: SessionWithImpersonatedBy } | null

async function getSession(cookie: string): Promise<SessionResponse> {
	try {
		const res = await apiServerFetch({ path: '/api/auth/get-session', request: { headers: { cookie } } })
		if (res.ok) return res.json()
	} catch { }
	return null
}

export const onRequest = defineMiddleware(async (ctx, next) => {
	ctx.locals.user = null
	ctx.locals.session = null

	const path = ctx.url.pathname
	const isAdmin = path.startsWith('/admin')
	const isProtected = isAdmin || path.startsWith('/me') || path === '/me' || path === '/onboarding'
	if (!isProtected) return next()

	const cookie = ctx.request.headers.get('cookie') ?? ''
	const data = await getSession(cookie)

	if (!data?.user) return ctx.redirect(`/login?next=${encodeURIComponent(path)}`)

	if (path === '/onboarding') {
		if (data.user.name) return ctx.redirect('/me')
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
