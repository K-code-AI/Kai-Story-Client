import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Dev-mode proxy so the PWA talks to a local Server without CORS pain.
// The play client lives on this port; :8300 is the admin door only.
export default defineConfig({
  plugins: [
    sveltekit({
      // SPA: adapter-static writes the bundle; the dev server is the front door.
      adapter: adapter({
        pages: 'build',
        assets: 'build',
        fallback: 'index.html',
        precompress: false,
        strict: true
      })
    })
  ],
  server: {
    port: 5173,
    // Always expose to the network: a phone on the same LAN is a first-class
    // player, and `npm run dev -- --host` is a flag nobody remembers.
    host: true,
    proxy: {
      '/api': { target: 'http://localhost:8300', changeOrigin: true },
      '/ws': { target: 'ws://localhost:8300', ws: true },
      '/healthz': { target: 'http://localhost:8300', changeOrigin: true }
    }
  }
});
