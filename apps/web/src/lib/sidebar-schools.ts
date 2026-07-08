import { apiServerFetch } from './api-base'

export type SidebarSchool = { id: string; name: string; slug: string; tools: { id: string; name: string }[] }

export async function fetchSidebarSchools(): Promise<SidebarSchool[]> {
	try {
		const listRes = await apiServerFetch({ path: '/schools' })
		if (!listRes.ok) return []
		const listData = await listRes.json() as { schools: { id: string; name: string; slug: string }[] }
		const schoolList = (listData.schools ?? []).filter((s) => !!s.slug)
		return await Promise.all(
			schoolList.map(async (s) => {
				try {
					const r = await apiServerFetch({ path: `/schools/${s.slug}` })
					if (!r.ok) return { id: s.id, name: s.name, slug: s.slug, tools: [] }
					const d = await r.json() as { tools: { id: string; name: string }[] }
					return {
						id: s.id,
						name: s.name,
						slug: s.slug,
						tools: (d.tools ?? []).map((t) => ({ id: t.id, name: t.name })),
					}
				} catch {
					return { id: s.id, name: s.name, slug: s.slug, tools: [] }
				}
			})
		)
	} catch {
		return []
	}
}
