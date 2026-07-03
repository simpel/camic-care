declare global {
  interface Window {
    __ENV__?: Record<string, string | undefined>
  }
}

export function getEnv(key: string, fallback: string): string {
  if (typeof window !== 'undefined') {
    return window.__ENV__?.[key] ?? (import.meta.env[key] as string | undefined) ?? fallback
  }
  return (import.meta.env[key] as string | undefined) ?? fallback
}
