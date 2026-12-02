import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Dev-mode proxy so the PWA talks to a local Server without CORS pain.
// In production the Server serves this bundle: same origin, no proxy.
export default defineConfig({
  plugins: [
    sveltekit({
      // SPA: the Server serves the built bundle (same-origin in production).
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
    proxy: {
      '/api': { target: 'http://localhost:8300', changeOrigin: true },
      '/ws': { target: 'ws://localhost:8300', ws: true },
      '/healthz': { target: 'http://localhost:8300', changeOrigin: true }
    }
  }
});
