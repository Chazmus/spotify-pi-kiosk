# AGENTS.md — Kitchen Jukebox

This repository is **Kitchen Jukebox**, an independent, self-hosted Spotify Connect kiosk and LAN guest queue web app. Originally forked from `MostOriginalIGN/spotify-pi-kiosk`, it now diverges significantly and should be treated as a standalone project rather than kept merge-compatible with upstream.

Keep changes simple, cohesive, and aligned with the design system and constraints below.

---

## Stack & Architecture

* **Runtime:** Node.js 22 (Docker `node:22-alpine` multi-stage build)
* **Backend:** Express (`server/index.js`) + Spotify Web API client (`server/spotifyClient.js`) + SSE (`server/eventBus.js`)
* **Frontend:** React 18 + Vite 6 + plain CSS (`src/`), no router/state-library/Tailwind bloat (targeted at low-RAM tablets like 2GB Android WebView kiosks)
* **Tests:** Vitest (`server/*.test.js`, `src/*.test.js*`) + React Testing Library (`jsdom`)
* **Deployment:** Standalone Docker Compose (`docker-compose.yml`), mounting `./data:/app/data` for OAuth tokens, device cache, and playlist recency (use a gitignored `docker-compose.override.yml` for local reverse-proxy networks like `proxy-net`)

Key entry points:
* `src/main.jsx` — Tiny entrypoint switching between `<App />` and `<GuestApp />` (`isGuestPath()`)
* `src/App.jsx` + `src/App.css` — Kiosk shell, overlays, and SSE/navigation wiring
* `src/styles/tokens.css`, `src/styles/base.css` — Monochrome design tokens, reset, typography, keyframes, reduced-motion
* `src/components/` — Shared UI primitives (`IconButton`, `Overlay`, `TrackRow`, `Toast`, `BlendImage`, `EmptyState`, `SideControls`)
* `src/hooks/` — Player polling/SSE, progress drift timer, scroll gestures, Wake Lock, toast, page transition, display timers, browse navigation, player commands
* `src/lib/` — Shared utilities (`api`, `format`, `playerState`, `guestStorage`, `demoMode`, `demoData`)
* `src/views/` — Feature views with co-located CSS (`NowPlaying/`, `Library/`, `Detail/`, `Guest/`)
* `server/index.js` — Server bootstrap instantiating dependencies and listening on `HOST:PORT`
* `server/app.js` — Express app factory mounting middleware, route groups, static SPA, and error handler
* `server/routes/{auth,player,browse,guest,helpers}.js` — Modular HTTP API route groups (`/guest` strictly read + queue-only)
* `server/spotifyClient.js` — Spotify API wrapper, token refresh, device resolution, player controls
* `server/spotifyPlaylists.js` — Playlist pagination, 2026 `items.item` normalization, recency extraction
* `server/spotifyRadio.js` — Scratchpad playlist matching, scope checks, and Song Radio Autoplay flow
* `server/guestQueue.js` — Guest URI validation, nickname sanitization, sliding-window rate limiter, attribution lifecycle
* `server/playlistRecency.js` — Persistent playlist recency sorting (`playlist-recency.json`)

---

## Visual & Styling Contract

Follow these rules for **all** new UI and refactor work. If an existing one-off clashes with these rules, prefer simplifying it into the shared pattern rather than adding a special case.

### 1. Monochrome Dark Glass First
* Default UI chrome is neutral white-on-dark (`#000` / `#070709` canvas, subtle translucent dark glass panels and `rgba(255, 255, 255, ...)` borders/surfaces).
* **No green in UI chrome:** Active icon states (`Heart`, `Shuffle`, `Repeat`, active rail/header buttons) and emphasized highlights use solid white (`#fff`, `--text-active`) with zero transparency, and active `glyph` toggles add a subtle glass backing (`--surface-glass-hover`) while resting icons stay borderless `--text-muted`. Do not use Spotify green on buttons, toggles, headers, chevrons, QR icons, Song Radio, focus/tap flashes, or anything in `/guest`.

### 2. Text Opacity Ramp
Use a consistent 4-step white hierarchy instead of ad-hoc alpha values:
* **Primary** (`rgba(255, 255, 255, 0.90)` / `#fff`) — Track titles, headings, active labels
* **Secondary** (`rgba(255, 255, 255, 0.62)`) — Artists, interactive icon defaults, readable metadata
* **Muted** (`rgba(255, 255, 255, 0.42)`) — Eyebrows, albums, timestamps, inactive glyph buttons, guest attribution
* **Faint** (`rgba(255, 255, 255, 0.28)`) — Placeholders, disabled controls, queue indices

### 3. Borderless Metadata Over Artwork
* Text floating over blurred album-art backdrops (Now Playing, focus mode, `UpNextCue`) must be **plain translucent text** with subtle `text-shadow` for legibility — no boxed pills, cards, or borders.
* Cards and borders belong only to discrete surfaces (overlays, drawers, `/guest` sections, QR frame).

### 4. Consistent Controls
* Icons in the same row must share the exact same class and resting opacity (no stray background circles, custom active colors, or one-off sizes).
* Keep buttons at least `40×40` on touch surfaces (minimum `34px` only inside compact secondary strips).

### 5. Touch & Low-RAM WebView Rules
* Always set `-webkit-tap-highlight-color: transparent` on interactive elements.
* Any control inside a vertically scrolling list (playlists grid, track lists, queue drawer, `/guest`) must use `touch-action: pan-y` so vertical swipe scrolling never gets swallowed.
* Use `touch-action: manipulation` on fixed chrome buttons (side rail, transport, modals).
* On `/guest`, inputs must explicitly set `user-select: text` and `font-size: 16px` (prevents global `user-select: none` breakage and iOS Safari zoom), and `.guestShell` must remain a fixed scrollable viewport overriding `#root { overflow: hidden }`.
* Avoid heavy CSS filters, extra runtime dependencies, or unneeded polling loops — this app runs smoothly on 2GB RAM hardware and should stay that way.

---

## Spotify Web API Constraints (2026 Dev Mode)

These behaviors were verified against live Spotify responses. Do not re-introduce code assuming legacy API endpoints work:

* **Removed / blocked endpoints:**
  * `GET /v1/recommendations` → `404`
  * `GET /v1/artists/{id}/related-artists` → `403 Forbidden`
  * `GET /v1/artists/{id}/top-tracks` → `403 Forbidden`
  * Algorithmic Spotify Radio playlists (`37i9d...`) are stripped from `GET /v1/search?type=playlist`.
* **Search limit cap:** `GET /v1/search` rejects `limit > 10` with `400 Invalid limit`. Always keep search `limit <= 10`.
* **Playlist read schema:** Spotify returns tracks under `items.items[].item` (legacy `tracks.items[].track` may still appear in fixtures/older shapes). `SpotifyClient.playlist()` normalizes both into `tracks.items[].track` and paginates via `/playlists/{id}/items?offset=...&limit=100`.
* **Playlist write endpoint:** Use `PUT /v1/playlists/{id}/items` (the old `/tracks` route is removed). Song Radio requires **both** `playlist-modify-public` and `playlist-modify-private` scopes so it works regardless of scratchpad playlist visibility.
* **Song Radio via Autoplay:** Playing a bare single-track `uris: [uri]` without `context_uri` does **not** trigger Spotify Autoplay on Spotify Connect speakers (it echoes the same track repeatedly in the queue). Playing a 1-track scratchpad playlist `context_uri` (`repeat: off`) triggers Spotify's native personalized Autoplay queue reliably. Keep the scratchpad playlist hidden from library views and recency tracking.
* **Queueing requires an active device:** `POST /me/player/queue` returns `404` when no speaker is active; surface a clear `409` message instructing the user to start playback first.

---

## Code & Testing Conventions

* **No TDZ bugs in React components:** Keep declarations strictly ordered (hooks/state before derived values and callbacks referencing them). Splitting oversized components per [REFACTOR_PLAN.md](REFACTOR_PLAN.md) is the long-term fix.
* **No nested interactive elements:** Never place a `<button>` inside a `<button>` (use a wrapper `<div>` with sibling buttons, e.g., track play + queue button).
* **Preserve smooth transitions:** Do not unmount animated overlays/cues immediately on hide (e.g., `UpNextCue` holds the last displayed track while `.is-visible` fades out).
* **Guest isolation:** `/guest` and `/api/guest/*` must remain strictly read + queue-only — never expose playback, skip, seek, volume, playlist hijack, or auth controls to guest endpoints or UI.
* **Tests:**
  * Call `cleanup()` in `afterEach` in React Testing Library suites (Vitest globals are disabled).
  * Every UI view/overlay change should keep or extend the render smoke tests in `src/main.test.jsx`.
  * Do not leave unused variables or dead CSS rules when refactoring.

---

## Verification & Git Hygiene

* **Authoritative build/test gate:** `Dockerfile` runs `npm test && npm run build` inside `node:22-alpine`. Always verify changes with:
  ```sh
  docker compose up -d --build
  ```
* **Quick local checks:**
  * `npm test` — Vitest unit + jsdom render tests
  * `npm run lint` — ESLint
  * `curl -fsS http://127.0.0.1:4928/api/health` — Verify live server health after rebuild
* **Secrets & privacy:**
  * Never commit `.env`, `data/`, or local `docker-compose.override.yml` (keep `.env` mode `0600`).
  * Never hardcode real Spotify client IDs/secrets, private domains, LAN IPs, or personal playlist IDs in tracked source files or docs — use generic placeholders in `.env.example` and documentation.
* **Commits:** Commit clean, focused changes on `master` after tests and build pass.
