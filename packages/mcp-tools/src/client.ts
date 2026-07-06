export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>

export interface IdentityOptions {
  accessToken?: string
}

export function buildHeaders(identity?: IdentityOptions): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (identity?.accessToken) headers['Authorization'] = `Bearer ${identity.accessToken}`
  return headers
}
