# Kai-Story — Client

Mobile-first PWA for playing Kai-Story (Linux desktop + Android). Talks to the
Server over `/api/v1` + `/ws`; never holds provider keys or game state.
See `../BUILD_PLAN.md` and `../docs/ui-reference-play-screen.jpg`.

## Dev

```bash
npm install
npm run dev        # http://localhost:5173, proxies /api + /ws to :8300
npm run build      # static SPA in build/ (served by the Server in prod)
npm run check      # svelte-check
```

Install on Android: serve the built app from the Server over the LAN, open in
Chrome → "Install app".
