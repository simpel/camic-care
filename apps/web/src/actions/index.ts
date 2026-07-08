import { defineAction } from 'astro:actions'
import { z } from 'astro:schema'
import { apiServerFetch } from '@/lib/api-base'
import { env } from 'cloudflare:workers'

function forwardHeaders(context: { request: Request }) {
	return {
		'Content-Type': 'application/json',
		cookie: context.request.headers.get('cookie') ?? '',
		origin: context.request.headers.get('origin') ?? context.request.headers.get('host') ?? '',
	}
}

export const server = {
	auth: {
		sendMagicLink: defineAction({
			input: z.object({ email: z.email(), next: z.string().regex(/^\/(?!\/)(?!\\)/).optional() }),
			handler: async ({ email, next }, ctx) => {
				const webBase = env.PUBLIC_BASE_WEB_URL
					?? import.meta.env.PUBLIC_BASE_WEB_URL
					?? 'http://localhost:4321'
				const destination = `${webBase}${next ?? '/me'}`
				const res = await apiServerFetch({
					path: '/api/auth/sign-in/magic-link',
					request: {
						method: 'POST',
						headers: forwardHeaders(ctx),
						body: JSON.stringify({ email, callbackURL: destination }),
					},
				})
				if (!res.ok) throw new Error(await res.text())
			},
		}),

		updateUser: defineAction({
			input: z.object({ name: z.string().min(1).max(100) }),
			handler: async ({ name }, ctx) => {
				const res = await apiServerFetch({
					path: '/api/auth/update-user',
					request: {
						method: 'POST',
						headers: forwardHeaders(ctx),
						body: JSON.stringify({ name }),
					},
				})
				if (!res.ok) throw new Error(await res.text())
			},
		}),
	},

	tools: {
		list: defineAction({
			handler: async (_, ctx) => {
				const res = await apiServerFetch({ path: '/api/admin/tools?includeInternal=true', request: { headers: forwardHeaders(ctx) } })
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		get: defineAction({
			input: z.object({ id: z.string() }),
			handler: async ({ id }, ctx) => {
				const res = await apiServerFetch({ path: `/api/admin/tools/${id}`, request: { headers: forwardHeaders(ctx) } })
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		updateMeta: defineAction({
			input: z.object({
				id: z.string(),
				name: z.string().optional(),
				schoolIds: z.array(z.string()).optional(),
				categoryIds: z.array(z.string()).optional(),
				headline: z.string().optional(),
				intensity: z.string().nullable().optional(),
				sessionPhase: z.string().nullable().optional(),
				mcpDescription: z.string().nullable().optional(),
				enabled: z.boolean().optional(),
			}),
			handler: async ({ id, ...meta }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${id}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify(meta) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		updatePrompt: defineAction({
			input: z.object({ id: z.string(), prompt: z.string().nullable() }),
			handler: async ({ id, prompt }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${id}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify({ prompt }) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		toggle: defineAction({
			input: z.object({ id: z.string(), enabled: z.boolean() }),
			handler: async ({ id, enabled }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${id}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify({ enabled }) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		delete: defineAction({
			input: z.object({ id: z.string() }),
			handler: async ({ id }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${id}`,
					request: { method: 'DELETE', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),
	},

	parameters: {
		add: defineAction({
			input: z.object({
				toolId: z.string(),
				name: z.string(),
				label: z.string(),
				type: z.enum(['string', 'number', 'boolean']).default('string'),
				description: z.string().nullable().optional(),
				required: z.boolean().optional(),
				placeholder: z.string().nullable().optional(),
				sortOrder: z.number().int().optional(),
			}),
			handler: async ({ toolId, ...param }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${toolId}/parameters`,
					request: { method: 'POST', headers: forwardHeaders(ctx), body: JSON.stringify(param) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		update: defineAction({
			input: z.object({
				toolId: z.string(),
				paramId: z.number(),
				name: z.string(),
				label: z.string(),
				type: z.enum(['string', 'number', 'boolean']).default('string'),
				description: z.string().nullable().optional(),
				required: z.boolean().optional(),
				placeholder: z.string().nullable().optional(),
				sortOrder: z.number().int().optional(),
			}),
			handler: async ({ toolId, paramId, ...param }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${toolId}/parameters/${paramId}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify(param) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		remove: defineAction({
			input: z.object({ toolId: z.string(), paramId: z.number() }),
			handler: async ({ toolId, paramId }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/tools/${toolId}/parameters/${paramId}`,
					request: { method: 'DELETE', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),
	},

	schools: {
		list: defineAction({
			handler: async (_, ctx) => {
				const res = await apiServerFetch({ path: `/api/admin/schools`, request: { headers: forwardHeaders(ctx) } })
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		create: defineAction({
			input: z.object({ id: z.string().min(1), name: z.string().min(1), slug: z.string().min(1), description: z.string().optional() }),
			handler: async (data, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/schools`,
					request: { method: 'POST', headers: forwardHeaders(ctx), body: JSON.stringify(data) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		update: defineAction({
			input: z.object({ id: z.string(), name: z.string().min(1).optional(), slug: z.string().min(1).optional(), description: z.string().optional() }),
			handler: async ({ id, ...rest }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/schools/${id}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify(rest) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		delete: defineAction({
			input: z.object({ id: z.string() }),
			handler: async ({ id }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/schools/${id}`,
					request: { method: 'DELETE', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),
	},

	categories: {
		list: defineAction({
			handler: async (_, ctx) => {
				const res = await apiServerFetch({ path: `/api/admin/categories`, request: { headers: forwardHeaders(ctx) } })
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		create: defineAction({
			input: z.object({ id: z.string().min(1), name: z.string().min(1) }),
			handler: async (data, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/categories`,
					request: { method: 'POST', headers: forwardHeaders(ctx), body: JSON.stringify(data) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		update: defineAction({
			input: z.object({ id: z.string(), name: z.string().min(1) }),
			handler: async ({ id, name }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/categories/${id}`,
					request: { method: 'PUT', headers: forwardHeaders(ctx), body: JSON.stringify({ name }) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),

		delete: defineAction({
			input: z.object({ id: z.string() }),
			handler: async ({ id }, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/categories/${id}`,
					request: { method: 'DELETE', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) throw new Error(await res.text())
				return res.json()
			},
		}),
	},

	analytics: {
		charts: defineAction({
			handler: async (_, ctx) => {
				const h = forwardHeaders(ctx)
				const [daily, invocations, schools] = await Promise.all([
					apiServerFetch({ path: `/api/admin/analytics/daily?days=30`, request: { headers: h } }).then((r) => r.json()),
					apiServerFetch({ path: `/api/admin/analytics/invocations?days=30`, request: { headers: h } }).then((r) => r.json()),
					apiServerFetch({ path: `/api/admin/analytics/schools`, request: { headers: h } }).then((r) => r.json()),
				])
				return {
					daily: (daily.daily ?? []) as Array<{ date: string; sessions: number }>,
					invocations: ((invocations.invocations ?? []) as Array<{ tool_id: string; count: number }>).slice(0, 10),
					schools: (schools.schools ?? []) as Array<{ school: string; count: number }>,
				}
			},
		}),
	},

	seed: {
		content: defineAction({
			handler: async (_, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/seed/content`,
					request: { method: 'POST', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) {
					const body = await res.text()
					throw new Error(`[${res.status}] ${body}`)
				}
			},
		}),

		usage: defineAction({
			handler: async (_, ctx) => {
				const res = await apiServerFetch({
					path: `/api/admin/seed/usage`,
					request: { method: 'POST', headers: forwardHeaders(ctx) },
				})
				if (!res.ok) {
					const body = await res.text()
					throw new Error(`[${res.status}] ${body}`)
				}
			},
		}),
	},
}
