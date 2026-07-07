import { useState } from 'react'
import { toast } from 'sonner'
import { actions } from 'astro:actions'
import { Button } from '@/components/ui/button'

type SeedType = 'content' | 'usage'

function SeedAction({ label, type }: { label: string; type: SeedType }) {
	const [loading, setLoading] = useState(false)

	async function handle() {
		setLoading(true)
		const { error } = await actions.seed[type]()
		setLoading(false)
		if (error) {
			toast.error(`Failed: ${error.message}`)
		} else {
			toast.success(`${label} seeded`)
		}
	}

	return (
		<Button onClick={handle} disabled={loading} variant="outline">
			{loading ? 'Seeding…' : label}
		</Button>
	)
}

export function SeedButton() {
	const isProd = import.meta.env.PROD

	return (
		<div className="flex gap-2">
			<SeedAction label="Seed content" type="content" />
			{!isProd && <SeedAction label="Seed usage" type="usage" />}
		</div>
	)
}
