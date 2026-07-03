export function getApiBase(locals?: App.Locals): string {
  const runtimeEnv = locals?.runtime?.env
  return runtimeEnv?.PUBLIC_BASE_API_URL
    ?? import.meta.env.PUBLIC_BASE_API_URL
    ?? 'http://localhost:8787'
}
