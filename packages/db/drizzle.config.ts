import { readdirSync } from 'fs'
import { defineConfig } from 'drizzle-kit'

const isRemote = process.env.DRIZZLE_REMOTE === '1'

function localDbUrl() {
  const d1Dir = '../../apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject'
  const dbFile = readdirSync(d1Dir).find(f => f.endsWith('.sqlite') && f !== 'metadata.sqlite')
  if (!dbFile) throw new Error('Local D1 SQLite not found — run `pnpm dev` first')
  return `${d1Dir}/${dbFile}`
}

export default defineConfig({
  schema: './src/schema.ts',
  out: '../../apps/api/migrations',
  dialect: 'sqlite',
  ...(isRemote
    ? {
        driver: 'd1-http',
        dbCredentials: {
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID!,
          databaseId: process.env.CLOUDFLARE_DATABASE_ID!,
          token: process.env.CLOUDFLARE_D1_TOKEN!,
        },
      }
    : {
        dbCredentials: { url: localDbUrl() },
      }),
})
