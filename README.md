# Kitchen Jukebox

A minimal, full-screen Spotify Connect jukebox PWA and LAN guest queue controller. Built for always-on shelf tablets (including low-RAM Android WebView kiosks) driving Spotify Connect speakers, with a dark monochrome aesthetic that stays out of the way of album artwork.

Originally forked from [`MostOriginalIGN/spotify-pi-kiosk`](https://github.com/MostOriginalIGN/spotify-pi-kiosk), now maintained independently.

![Now playing](images/screenshot-now-playing-controls.png)

<p align="center">
  <img src="images/screenshot-library.png" width="49%" alt="Library view" />
  <img src="images/screenshot-queue.png" width="49%" alt="Queue drawer" />
</p>

## Features

* **Now Playing & Focus Mode** — Fullscreen artwork with blurred backdrop crossfades, auto-hiding controls, touch-friendly vertical volume strip (`+`/`−` steps + drag slider), Screen Wake Lock, and optional dim/blackout timers when idle.
* **Up Next Lower-Third** — Borderless bottom-right preview of the next track (with artwork and guest requester credit when queued) that slowly fades and slides in during the last 15 seconds of focus mode.
* **Pure-Spotify Song Radio** — Uses a 1-track scratchpad playlist (`Kitchen Jukebox Radio`) to tap into Spotify's native Autoplay engine without needing the deprecated `/v1/recommendations` endpoint. Hidden from library views and recency sorting.
* **Library & Playlist Management** — Playlists sorted by recently played, clickable `Your Playlists` header opening the full grid, paginated playlist track lists (up to 500 tracks via Spotify's 2026 `items.item` API), and per-track Queue buttons across playlists, albums, and artist top tracks.
* **LAN Guest QR Queue (`/guest`)** — Scannable offline SVG QR modal on the kiosk pointing guests to a mobile-friendly `/guest` page on local Wi-Fi. Guests can search tracks and add them to the queue with an optional nickname (shown on Now Playing, the Queue drawer, and Up Next) with sliding-window rate limiting and duplicate blocking — zero playback, skip, volume, or logout controls.
* **Tablet & PWA Ready** — Web app manifest, SVG icon, configurable built-in virtual keyboard toggle (`VIRTUAL_KEYBOARD_ENABLED=0` for native Android/iOS keyboards), and touch-optimized scroll gestures.

## Requirements

* Docker + Docker Compose (recommended), **or** Node.js 20+
* A [Spotify Developer app](https://developer.spotify.com/dashboard) (Spotify Premium account required for playback control)
* A Spotify Connect speaker or receiver

## Quick Start (Docker Compose)

1. Create `.env` from `.env.example` and lock down permissions:
   ```sh
   cp .env.example .env
   chmod 600 .env
   ```
2. Fill in `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, and `SPOTIFY_DEVICE_NAME`.
   * Add your exact `SPOTIFY_REDIRECT_URI` to your Spotify Developer app settings (for example `http://127.0.0.1:4928/api/auth/callback` or your HTTPS reverse-proxy URL).
   * Note: `docker-compose.yml` attaches to an external Docker bridge network named `proxy-net` (`docker network create proxy-net` if it does not exist, or remove the network block for standalone use).
3. Build and start (the Dockerfile runs `npm test && npm run build` automatically):
   ```sh
   docker compose up -d --build
   ```
4. Open the app and authorize Spotify via `/api/auth/login`. Tokens, device cache, and playlist recency persist in `./data/`.

## Local Development

```sh
cp .env.example .env
npm install
npm run dev
```

* Frontend dev server: `http://127.0.0.1:5173` (proxies `/api` to port `4928`)
* Demo mode without Spotify credentials:
  * Library view: `http://127.0.0.1:5173/?demo=library`
  * Now Playing view: `http://127.0.0.1:5173/?demo=now`
* Run tests and lint:
  ```sh
  npm test
  npm run lint
  ```

## Song Radio Setup

Spotify deprecated `/v1/recommendations` for development-mode apps, so Song Radio uses a dedicated scratchpad playlist to trigger Spotify's native Autoplay queue:

1. Create a playlist on your Spotify account named `Kitchen Jukebox Radio` (private or public).
2. Optionally set `SPOTIFY_RADIO_PLAYLIST_ID` in `.env` (otherwise the server auto-discovers it by `SPOTIFY_RADIO_PLAYLIST_NAME`).
3. Visit `/api/auth/login` once to grant `playlist-modify-public` and `playlist-modify-private` scopes.

The utility playlist is automatically filtered out of Home, All Playlists, and recency history.

## Guest Queue (`/guest`)

Tap the QR icon on the side rail or Now Playing header to display a scannable QR code for guests on your home network:

* Set `GUEST_BASE_URL` in `.env` (e.g. `http://192.168.1.50:4928`) when `PUBLIC_BASE_URL` is behind a VPN/Tailscale domain so LAN phones can scan and open `/guest` directly.
* Guests only have access to `/api/guest/status`, `/api/guest/search`, `/api/guest/queue`, and `/api/guest/qr.svg`.
* Rate limiting defaults to `3` tracks per guest per `10` minutes (`GUEST_RATE_LIMIT_MAX`, `GUEST_RATE_LIMIT_WINDOW_MS`), tracked via persistent client ID cookie/header with IP fallback.

## Configuration

See [`.env.example`](.env.example) for the full template.

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` in Docker / LAN deployments |
| `PORT` | `4928` | HTTP listen port |
| `PUBLIC_BASE_URL` | `http://127.0.0.1:4928` | Primary public URL for the kiosk |
| `SPOTIFY_CLIENT_ID` | — | Spotify Developer app client ID |
| `SPOTIFY_CLIENT_SECRET` | — | Spotify Developer app client secret |
| `SPOTIFY_REDIRECT_URI` | `http://127.0.0.1:4928/api/auth/callback` | Must match Spotify dashboard config |
| `SPOTIFY_DEVICE_NAME` | Machine hostname | Exact Spotify Connect speaker name |
| `SPOTIFY_MARKET` | `US` | ISO market code for album/artist lookups |
| `TOKEN_STORE_PATH` | `./data/tokens.json` | Persisted OAuth tokens |
| `SPOTIFY_DEVICE_CACHE_PATH` | `./data/device-cache.json` | Cached target Connect device ID |
| `PLAYLIST_RECENCY_PATH` | `./data/playlist-recency.json` | Persisted playlist recency timestamps |
| `DEVICE_HINT_ENABLED` | `1` | Set `0` to hide the Spotify Connect overlay |
| `DEVICE_HINT_INTERVAL_MS` | `300000` | Interval for repeating the device hint |
| `VIRTUAL_KEYBOARD_ENABLED` | `1` | Set `0` to use native tablet/phone keyboards |
| `GUEST_ENABLED` | `1` | Set `0` to disable `/guest` and QR buttons |
| `GUEST_BASE_URL` | Request origin / `PUBLIC_BASE_URL` | Explicit LAN base URL encoded into QR SVG |
| `GUEST_RATE_LIMIT_MAX` | `3` | Max tracks queued per guest per window |
| `GUEST_RATE_LIMIT_WINDOW_MS` | `600000` | Sliding rate-limit window in milliseconds |
| `SPOTIFY_RADIO_PLAYLIST_ID` | Auto-discovered by name | Scratchpad playlist ID for Song Radio |
| `SPOTIFY_RADIO_PLAYLIST_NAME` | `Kitchen Jukebox Radio` | Scratchpad playlist name to match & hide |

Legacy Raspotify/librespot token sync vars (`SPOTIFY_SYNC_CONNECT_TOKEN`, `SPOTIFY_CONNECT_TOKEN_PATH`) are also still wired in `server/config.js` and `deploy/` pending cleanup.

## Project Docs

* [AGENTS.md](AGENTS.md) — Engineering conventions, styling contract, and Spotify 2026 API gotchas
* [REFACTOR_PLAN.md](REFACTOR_PLAN.md) — Phased plan to modularize `src/main.jsx` and `src/styles.css` into clean reusable components

## License

MIT — see [LICENSE](LICENSE).
