import { createAuthClient } from 'better-auth/client'
import { adminClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  baseURL: import.meta.env.PUBLIC_BASE_API_URL ?? 'http://localhost:3001',
  plugins: [adminClient()],
  fetchOptions: { credentials: 'include' },
})
