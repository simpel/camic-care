// Brand name, centralized so a future rename touches one place plus .env.
// Duplicated from apps/web/lib/app-name.ts on purpose — email templates live
// in @repo/ui and can't import an app-specific module, but process.env is
// process-wide, so reading the same var here stays in sync automatically.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "Camic Health";
