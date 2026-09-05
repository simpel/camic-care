// On Vercel, NODE_ENV is "production" for both Preview and Production
// builds — VERCEL_ENV is what actually distinguishes them (VERCEL_ENV is
// unset for local runs, where NODE_ENV is the only signal). Same pattern as
// packages/db/prisma/seed/index.ts's production guard.
export function isProduction(): boolean {
  const vercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV;
  const isVercelProduction = vercelEnv === "production";
  const isLocalProduction = !vercelEnv && process.env.NODE_ENV === "production";
  return isVercelProduction || isLocalProduction;
}
