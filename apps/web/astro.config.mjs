import { defineConfig, sessionDrivers } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';

import sentry from '@sentry/astro';

export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  integrations: [react(), sentry()],
  // lruCache avoids the adapter auto-provisioning a Cloudflare KV namespace for
  // sessions, which the API token lacks permission to create. Sessions are not
  // used in the web layer — admin auth is handled by the API worker.
  session: {
    driver: sessionDrivers.lruCache(),
  },
  vite: {
    resolve: {
      alias: {
        '@': '/src',
      },
      dedupe: ['react', 'react-dom'],
    },
    ssr: {
      noExternal: true,
    },
  },
});