import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { getApiBase } from '@/lib/api-base'

async function runSeed(endpoint: string): Promise<void> {
  const res = await fetch(`${getApiBase()}/api/admin/seed/${endpoint}`, {
    method: 'POST',
    credentials: 'include',
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `HTTP ${res.status}`)
  }
}

function SeedAction({ label, endpoint }: { label: string; endpoint: string }) {
  const [loading, setLoading] = useState(false)

  async function handle() {
    setLoading(true)
    try {
      await runSeed(endpoint)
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
