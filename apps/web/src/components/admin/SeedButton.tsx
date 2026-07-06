import { useState } from 'react'
import { toast } from 'sonner'
import { actions } from 'astro:actions'
import { Button } from '@/components/ui/button'

type SeedType = 'content' | 'usage'

function SeedAction({ label, type }: { label: string; type: SeedType }) {
  const [loading, setLoading] = useState(false)

  async function handle() {
    setLoading(true)
    try {
      await actions.seed[type]()
      toast.success(`${label} seeded`)
    } catch (err) {
      toast.error(`Failed: ${err instanceof Error ? err.message : err}`)
    } finally {
      setLoading(false)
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
      <SeedAction label="Seed content" endpoint="content" />
      {!isProd && <SeedAction label="Seed usage" endpoint="usage" />}
    </div>
  )
}
