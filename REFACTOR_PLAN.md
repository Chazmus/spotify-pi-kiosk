# Refactor Plan — Clean Architecture & Design System

> **Status: Complete (Phases 0–5).** The frontend monolith (`src/main.jsx`, `src/styles.css`, `src/guestApp.jsx`) has been split into `src/styles/`, `src/components/`, `src/lib/`, `src/hooks/`, and `src/views/` with pure monochrome dark-glass active states; legacy `deploy/`, `server/connectTokenSync.js`, and Pi/Raspotify route aliases have been removed; `docker-compose.yml` is standalone; and the backend is split into `server/app.js`, `server/routes/{auth,player,browse,guest,helpers}.js`, `server/spotifyPlaylists.js`, and `server/spotifyRadio.js`. `public/icon.svg` and `src/virtualKeyboard.*` were intentionally kept.

This plan breaks up the monolithic frontend into small, readable, reusable modules with one consistent styling system — **without** rewriting the app in a new framework or adding heavy dependencies.

Stay on **React 18 + Vite 6 + plain CSS (design tokens)**. No Tailwind, no Redux, no client-side router package, no TypeScript migration. Keep it lean so it stays fast on 2GB RAM kiosk tablets.

---

## Why Refactor Now

Current file sizes and rough edges:

* `src/main.jsx` — **2,604 lines** (every view, overlay, hook, helper, and ~200 lines of demo fixtures)
* `src/styles.css` — **2,818 lines** (single global stylesheet with ad-hoc `rgba(...)` alphas and `!important` overrides)
* `src/guestApp.jsx` — **414 lines** (duplicates track-row and toast styling patterns from the kiosk UI)
* `eslint.config.js` — `no-unused-vars` is currently **disabled** for all `**/*.jsx` files
* `server/spotifyClient.js` (773 lines) and `server/index.js` (459 lines) — already fairly modular around them, just getting long

Symptoms this caused:
* TDZ crashes (`Cannot access '...' before initialization`) inside large components where hooks, derived state, and callbacks tangle together.
* Visual drift (boxed pill over artwork, green tap highlights on neutral headers, stray background circle and accidental green on Song Radio) caused by one-off CSS classes instead of shared primitives.
* Dead/duplicated CSS (e.g., unused `.trackRow` rules sitting right next to `.trackItem` / `.trackRowMain`).

---

## Core Guiding Principles

1. **Simple over clever.** Shallow folders, boring readable React, explicit props.
2. **One way to do each thing.** Prefer slightly adjusting a one-off UI detail to fit the shared component/token system rather than preserving accidental quirks with extra CSS flags.
3. **Every phase ships independently.** Keep `npm test && npm run build` (and `docker compose up -d --build`) green after every phase.
4. **No behavior regressions.** Preserve all existing features: Now Playing + focus mode + volume strip + Up Next cue, Song Radio, recency-sorted playlists + full grid + paginated track lists + Queue buttons, and isolated `/guest` QR queue.

---

## Target Folder Structure

```text
src/
  main.jsx                 # Tiny entrypoint: /guest vs <App /> mount
  App.jsx                  # Top-level view shell + SSE wiring (~150-200 lines)
  styles/
    tokens.css             # CSS custom properties (colors, text ramp, radii, spacing, z-index, timing)
    base.css               # Reset, typography, html/body/#root, reduced-motion, keyframes
  components/
    IconButton.jsx         # Shared variants: glyph | glass | rail (pure monochrome, solid-white active)
    Overlay.jsx            # Shared backdrop + Escape/backdrop close (Search, Queue, Guest QR)
    TrackRow.jsx           # Shared row for playlists, albums, artists, queue drawer, and /guest
    Toast.jsx              # Shared toast with tone="notice" | "error"
    BlendImage.jsx         # Crossfading artwork stack
    EmptyState.jsx         # Setup / login / empty library states
  lib/
    api.js                 # fetch JSON helper (shared by kiosk and guest)
    format.js              # formatMs, artists, largestImage, readableType, contextName
    playerState.js         # mergePlayerState, applyPlayerOptimistic, applyLocalPlayerHint
    demoData.js            # Demo fixtures extracted out of production views
    demoMode.js            # Existing ?demo parser
  hooks/
    usePlayer.js           # Polling, SSE subscription, refresh scheduling
    useProgress.js         # Drift-corrected playback progress timer
    useScrollGestures.js   # Touch axis-locked scrolling
    useWakeLock.js         # Screen Wake Lock lifecycle
    useToast.js            # Unified notice/error toast state hook
  views/
    NowPlaying/
      NowPlaying.jsx
      VolumeStrip.jsx
      UpNextCue.jsx
      QueueDrawer.jsx
      DeviceConnectHint.jsx
    Library/
      LibraryView.jsx
      AllPlaylistsView.jsx
      MediaSection.jsx
      MediaTile.jsx
      SearchOverlay.jsx
    Detail/
      DetailView.jsx       # Dispatches CollectionDetail vs ArtistDetail
      CollectionDetail.jsx
      ArtistDetail.jsx
      DetailTrackList.jsx
    Guest/
      GuestApp.jsx
      GuestQrOverlay.jsx
```

Optional light backend cleanup (Phase 5, only if still helpful after frontend cleanup):
```text
server/
  routes/
    auth.js
    player.js
    browse.js
    guest.js
```

CSS can sit co-located alongside each view/component (`TrackRow.css`, `NowPlaying.css`, etc.) imported directly in JS — Vite bundles it cleanly into one stylesheet with zero extra tooling.

---

## One-Offs to Normalize or Prune

Don't blindly copy every quirk across during the refactor. Clean these up as we go:

* **Consolidate button variants into `IconButton`:**
  * `variant="glyph"` — Transport secondary icons (`Heart`, `Shuffle`, `Repeat`, `Radio`). Default `--text-muted` (`0.42`), no background circle, hover `--text-secondary` (scoped to `@media (hover: hover)`). Active state uses solid white (`--text-active: #fff`, zero transparency) with a subtle glass backing (`--surface-glass-hover`).
  * `variant="glass"` — Header/modal icon buttons (`Queue`, `QR`, `Close`, `Back`). Consistent `36–40px` square/circle translucent dark surface, monochrome active/pressed state.
  * `variant="rail"` — Left-rail navigation buttons (`Library`, `Search`, `QR`, `Now Playing`). Monochrome only.
* **Unify `TrackRow`:** One grid component used across Playlist detail, Album detail, Artist popular tracks, Queue drawer, and `/guest` search/up-next lists. Standardize thumbnail sizes (`40–48px`), truncation, duration formatting, optional index, optional requester subtitle, and optional trailing action button (`Queue` / `Queued`).
* **Unify `Toast`:** Merge kiosk `Toast` / `NoticeToast` and `/guest` inline notice colors onto the same surface/error tokens (`--surface-notice`, `--surface-error`).
* **Unify `Overlay`:** Search, Queue drawer, and Guest QR modal share backdrop blur, z-index token, click-outside close, and Escape-key close.
* **Remove dead CSS & stray `!important`:** Drop unused `.trackRow` styles and replace `.smallGlyph` `!important` overrides once button specificity is clean.
* **Normalize text colors to the 4-step token ramp:** Snap scattered values (`0.32`, `0.34`, `0.36`, `0.38`, `0.40`, `0.42`, `0.45`, `0.48`, `0.50`, `0.54`, `0.56`, `0.58`, `0.62`, `0.65`, `0.72`, `0.78`, `0.82`, `0.85`, `0.88`, `0.92`) onto `--text-primary`, `--text-secondary`, `--text-muted`, and `--text-faint`.
* **Prune legacy Pi/Raspotify pieces (confirm before deleting):**
  * `src/virtualKeyboard.jsx` + `src/virtualKeyboard.test.js` (unused when `VIRTUAL_KEYBOARD_ENABLED=0`)
  * `deploy/` systemd/Raspotify scripts and `server/connectTokenSync.js`
  * `/api/raspotify/event` and `/api/player/transfer-to-pi` aliases in `server/index.js`

---

## Phased Implementation Plan

### Phase 0 — Baseline & Lint Guardrails
* Re-enable `no-unused-vars` for `**/*.jsx` in `eslint.config.js` (with `eslint-plugin-react-hooks` optional if we want hook-deps checks, or keep deps minimal).
* Add a quick check that `npm run lint && npm test && npm run build` passes before splitting code.
* **Gate:** Green lint, tests, and build; zero behavior changes.

### Phase 1 — Design Tokens & Base CSS
* Create `src/styles/tokens.css` defining:
  * Surfaces: `--bg-canvas`, `--surface-subtle`, `--surface-glass`, `--surface-elevated`, `--surface-notice`, `--surface-error`
  * Borders: `--border-subtle`, `--border-default`
  * Text ramp: `--text-primary`, `--text-secondary`, `--text-muted`, `--text-faint`
  * Active text/icon: `--text-active: #fff` (solid white, zero transparency — no Spotify green in UI chrome)
  * Radii: `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-pill`
  * Touch targets: `--tap-min: 40px`, `--tap-compact: 36px`
  * Z-index layers: `--z-backdrop`, `--z-cue`, `--z-rail`, `--z-toast`, `--z-overlay`, `--z-modal`
  * Motion: `--ease-out`, `--dur-fast`, `--dur-base`, `--dur-slow`
  * Backdrop legibility shadow: `--text-shadow-art`
* Extract reset, keyframes, and reduced-motion rules into `src/styles/base.css`.
* Import both before `styles.css` so subsequent phases migrate selectors incrementally without a flag-day rewrite.
* **Gate:** Visual parity on `?demo=library`, `?demo=now`, and `/guest`; `npm test && npm run build` green.

### Phase 2 — Reusable UI Primitives (`src/components/`)
* Build `IconButton`, `Overlay`, `TrackRow`, `Toast`, `BlendImage`, and `EmptyState` using tokens from Phase 1.
* Add focused unit/render tests for `IconButton` (verifies monochrome default and solid-white `is-active` state across variants) and `TrackRow` (verifies no nested `<button>` elements).
* Migrate kiosk buttons, overlays, toasts, and track lists onto these primitives one screen at a time.
* **Gate:** All new and existing tests pass; zero duplicate button/toast/track-row markup across kiosk and `/guest`.

### Phase 3 — Extract `src/lib/` & `src/hooks/`
* Move pure utilities (`api`, `format`, `playerState`, `demoData`) into `src/lib/`.
* Move side-effect hooks (`usePlayer`, `useProgress`, `useScrollGestures`, `useWakeLock`, `useToast`) into `src/hooks/`.
* Share `src/lib/api.js` and `src/lib/format.js` with `GuestApp` to drop duplicated `guestApi()` / `formatDuration()` code.
* Move pure helper tests (e.g., `shouldShowUpNext`, `playerState` transitions) right next to their modules.
* **Gate:** `src/main.jsx` drops sharply in size; no hook ordering or TDZ regressions; `docker compose up -d --build` healthy.

### Phase 4 — Split Views & Co-Located CSS
* Extract `NowPlaying/`, `Library/`, `Detail/`, and `Guest/` into `src/views/`.
* Move each view's CSS out of `src/styles.css` into its matching co-located stylesheet, snapping hardcoded alphas/radii/z-indexes to tokens and deleting dead rules (including `.trackRow` and stray `!important` hacks).
* Delete the old monolithic `src/styles.css` once empty; reduce `src/main.jsx` to the tiny bootstrap file mounting `<GuestApp />` or `<App />`.
* **Gate:** Full smoke test suite passes in Docker build; live smoke check on Fire HD 8 tablet (Now Playing, Focus Mode + Up Next cue, Song Radio, Playlists grid + track list + Queue, Guest QR modal + `/guest` phone flow).

### Phase 5 — Legacy Pruning & Optional Backend Tidy
* Confirm which legacy Pi/Raspotify pieces are no longer wanted and remove them cleanly in one dedicated commit (updates to `deploy/`, `src/virtualKeyboard.jsx`, `server/connectTokenSync.js`, alias routes, and `.env.example`).
* Optionally split `server/index.js` route groups into `server/routes/{auth,player,browse,guest}.js` and extract Spotify playlist/radio helpers out of `server/spotifyClient.js` if those files still feel crowded.
* **Gate:** `npm run lint && npm test && npm run build`, live container health check, clean secret scan.

---

## Definition of Done

* `src/main.jsx` is under ~20 lines; `src/App.jsx` is under ~200 lines; no single UI file exceeds ~300 lines.
* `src/styles.css` monolith is gone — replaced by `tokens.css`, `base.css`, and small co-located stylesheets with zero `!important` hacks on interactive buttons.
* Every button, overlay, toast, and track row comes from `src/components/`.
* `eslint` enforces unused variables in `.jsx` files with zero errors.
* All tests pass in Docker (`docker compose up -d --build`) and the tablet UI looks cohesive across every screen.
