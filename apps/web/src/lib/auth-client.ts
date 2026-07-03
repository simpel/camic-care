import { createAuthClient } from 'better-auth/client'
import { getEnv } from './env'

export const authClient = createAuthClient({
  baseURL: getEnv('PUBLIC_BASE_API_URL', 'http://localhost:8787'),
  fetchOptions: { credentials: 'include' },
})
