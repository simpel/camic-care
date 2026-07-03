import type { APIRoute } from 'astro'
import { z } from 'zod'

const schema = z.object({ email: z.string().email() })

export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => null)
  const result = schema.safeParse(body)

  if (!result.success) {
    return new Response(JSON.stringify({ error: 'Invalid email' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // TODO: store email or forward to mailing list provider
  console.log('Waitlist signup:', result.data.email)

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
