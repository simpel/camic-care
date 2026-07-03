import { createAuthClient } from 'better-auth/client'
import { adminClient, magicLinkClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  baseURL: import.meta.env.PUBLIC_BASE_API_URL ?? 'http://localhost:3001',
  plugins: [adminClient(), magicLinkClient()],
  fetchOptions: { credentials: 'include' },
})
