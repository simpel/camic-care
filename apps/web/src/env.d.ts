/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    user: import('better-auth/plugins/admin').UserWithRole | null
    session: import('better-auth/plugins/admin').SessionWithImpersonatedBy | null
    runtime?: {
      env: {
        PUBLIC_BASE_API_URL?: string
        PUBLIC_BASE_WEB_URL?: string
        PUBLIC_BASE_MCP_URL?: string
        [key: string]: string | undefined
      }
    }
  }
}
