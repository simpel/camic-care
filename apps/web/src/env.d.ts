/// <reference types="astro/client" />

interface CloudflareEnv {
  PUBLIC_BASE_MCP_URL: string;
  PUBLIC_BASE_WEB_URL: string;
  RESEND_API_KEY: string;
  API: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
}

declare module 'cloudflare:workers' {
  export const env: CloudflareEnv;
}

declare namespace App {
  interface Locals {
    user: import('better-auth/plugins/admin').UserWithRole | null
    session: import('better-auth/plugins/admin').SessionWithImpersonatedBy | null
  }
}
