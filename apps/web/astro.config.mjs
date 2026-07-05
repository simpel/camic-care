import { defineConfig, sessionDrivers } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  integrations: [react()],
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
      // Bundle deps into the worker — workerd can't `require()` CJS at runtime.
      noExternal: true,
      // Vite 8 Environment API: this configures the SSR optimizer (deps_ssr),
      // which is the one that threw "file does not exist in deps_ssr".
      optimizeDeps: {
        include: ['recharts', 'gsap', 'astro/actions/runtime/entrypoints/server.js'],
      },
    },
    // Client environment optimizer (deps). recharts/gsap live inside
    // client:load islands so they hit both optimizers. Pre-bundling both at
    // startup stops Vite re-optimizing mid-session on first navigation and
    // deleting prebundles while a request holds the old hash. Add new island
    // deps here + in ssr.optimizeDeps if the same error reappears.
    optimizeDeps: {
      include: ['recharts', 'gsap', 'astro/actions/runtime/entrypoints/server.js'],
    },
  },
});