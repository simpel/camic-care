/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    user: import('better-auth/plugins/admin').UserWithRole | null
    session: import('better-auth/plugins/admin').SessionWithImpersonatedBy | null
  }
}
