/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: Env;
}

declare namespace App {
  interface Locals {
    user: import('better-auth/plugins/admin').UserWithRole | null
    session: import('better-auth/plugins/admin').SessionWithImpersonatedBy | null
  }
}
