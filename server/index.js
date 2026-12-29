import crypto from "node:crypto";
import express from "express";
import path from "node:path";
import QRCode from "qrcode";
import { fileURLToPath } from "node:url";
import { config, spotifyScopes } from "./config.js";
import { EventBus } from "./eventBus.js";
import {
  GuestQueueManager,
  parseTrackUri,
  resolveGuestKey,
  sanitizeGuestName,
  sanitizeTrackName
} from "./guestQueue.js";
import { SpotifyClient, SpotifyError, spotifyErrorMessage } from "./spotifyClient.js";
import { TokenStore } from "./tokenStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const events = new EventBus();
const tokenStore = new TokenStore(config.tokenStorePath);
const spotify = new SpotifyClient({ config: config.spotify, tokenStore });
const guestQueue = new GuestQueueManager({
  maxRequests: config.guest.rateLimitMax,
  windowMs: config.guest.rateLimitWindowMs
});
const authStates = new Set();

app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: spotify.configured });
});

app.get("/api/config", async (req, res, next) => {
  try {
    res.json({
      configured: spotify.configured,
      authenticated: await spotify.isAuthenticated(),
      deviceName: config.spotify.deviceName,
      deviceHint: config.deviceHint,
      virtualKeyboardEnabled: config.virtualKeyboard.enabled,
      guest: {
        enabled: config.guest.enabled,
        url: resolveGuestUrl(req),
        rateLimitMax: config.guest.rateLimitMax,
        rateLimitWindowMs: config.guest.rateLimitWindowMs
      },
      radio: {
        enabled: Boolean(
          config.spotify.radioPlaylistId || config.spotify.radioPlaylistName
        ),
        authorized: await spotify.hasRadioScopes()
      },
      envFile: path.join(process.cwd(), ".env")
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/login", (_req, res) => {
  if (!spotify.configured) {
    res.status(400).send("Spotify client credentials are not configured.");
    return;
  }
  const state = crypto.randomBytes(16).toString("hex");
  authStates.add(state);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.spotify.clientId,
    scope: spotifyScopes.join(" "),
    redirect_uri: config.spotify.redirectUri,
    state
  });
  res.redirect(`https://accounts.spotify.com/authorize?${params}`);
});

app.get("/api/auth/callback", async (req, res, next) => {
  try {
    const { code, state, error } = req.query;
    if (error) throw new Error(String(error));
    if (!code || !state || !authStates.has(String(state))) {
      res.status(400).send("Invalid Spotify authentication callback.");
      return;
    }
    authStates.delete(String(state));
    await spotify.exchangeCode(String(code));
    events.emit("auth", { authenticated: true });
    res.redirect("/");
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", async (_req, res, next) => {
  try {
    await tokenStore.clear();
    events.emit("auth", { authenticated: false });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/player/state", route(async () => guestQueue.enrichState(await spotify.getState())));
app.get("/api/player/queue", route(async () => {
  try {
    return guestQueue.enrichQueue(await spotify.getQueue());
  } catch (error) {
    if (error instanceof SpotifyError && (error.status === 404 || error.status === 403)) {
      return { queue: [] };
    }
    throw error;
  }
}));

app.post("/api/player/queue", async (req, res, next) => {
  try {
    const parsed = parseTrackUri(req.body?.uri);
    if (!parsed) {
      res.status(400).json({ error: "Invalid Spotify track URI." });
      return;
    }
    try {
      await spotify.addToQueue(parsed.uri);
    } catch (error) {
      if (
        error instanceof SpotifyError &&
        (error.status === 404 || /not found|no active device/i.test(spotifyErrorMessage(error)))
      ) {
        res.status(409).json({
          error: `${config.spotify.deviceName} isn't playing right now — tap a track or Play first.`
        });
        return;
      }
      throw error;
    }
    events.emit("player-command", {});
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/guest/qr.svg", async (req, res, next) => {
  if (!config.guest.enabled) {
    res.status(404).json({ error: "Guest queue is disabled." });
    return;
  }
  try {
    const svg = await QRCode.toString(resolveGuestUrl(req), {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0a0a0a", light: "#ffffff" }
    });
    res.type("image/svg+xml").set("Cache-Control", "no-store").send(svg);
  } catch (error) {
    next(error);
  }
});

app.get("/api/guest/status", async (req, res, next) => {
  if (!config.guest.enabled) {
    res.status(404).json({ error: "Guest queue is disabled." });
    return;
  }
  try {
    const guestKey = resolveGuestKey(req);
    const authenticated = await spotify.isAuthenticated();
    if (!authenticated) {
      res.json({
        enabled: true,
        authenticated: false,
        deviceName: config.spotify.deviceName,
        nowPlaying: null,
        queue: [],
        rateLimit: guestQueue.getRateLimitStatus(guestKey)
      });
      return;
    }
    const [rawState, rawQueue] = await Promise.all([
      spotify.getState().catch(() => null),
      spotify.getQueue().catch(() => ({ queue: [] }))
    ]);
    const state = guestQueue.enrichState(rawState);
    const queueData = guestQueue.enrichQueue(rawQueue);
    res.json({
      enabled: true,
      authenticated: true,
      deviceName: config.spotify.deviceName,
      nowPlaying: summarizeGuestTrack(state?.item, {
        isPlaying: Boolean(state?.is_playing)
      }),
      queue: summarizeGuestQueue(queueData?.queue, state?.item?.id),
      rateLimit: guestQueue.getRateLimitStatus(guestKey)
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/guest/search", async (req, res, next) => {
  if (!config.guest.enabled) {
    res.status(404).json({ error: "Guest queue is disabled." });
    return;
  }
  try {
    const query = String(req.query.q || "").trim().slice(0, 120);
    if (!query) {
      res.json({ tracks: [] });
      return;
    }
    const results = await spotify.search(query, "track", 10);
    res.json({
      tracks: (results?.tracks?.items || [])
        .filter(Boolean)
        .map((track) => summarizeGuestTrack(track))
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/guest/queue", async (req, res, next) => {
  if (!config.guest.enabled) {
    res.status(404).json({ error: "Guest queue is disabled." });
    return;
  }
  try {
    const parsed = parseTrackUri(req.body?.uri);
    if (!parsed) {
      res.status(400).json({ error: "Invalid Spotify track URI." });
      return;
    }
    const guestName = sanitizeGuestName(req.body?.guestName);
    const requestedBy = guestName || "Guest";
    const trackName = sanitizeTrackName(req.body?.trackName);
    const guestKey = resolveGuestKey(req);

    if (guestQueue.isTrackBlockedAsDuplicate(parsed.trackId)) {
      res.status(409).json({ error: "That track is already playing or queued." });
      return;
    }

    const rateLimit = guestQueue.getRateLimitStatus(guestKey);
    if (!rateLimit.allowed) {
      res.status(429).json({
        error: `Queue limit reached — try again in ${formatRetryWait(rateLimit.retryAfterMs)}.`,
        rateLimit
      });
      return;
    }

    try {
      await spotify.addToQueue(parsed.uri);
    } catch (error) {
      if (
        error instanceof SpotifyError &&
        (error.status === 404 || /not found|no active device/i.test(spotifyErrorMessage(error)))
      ) {
        res.status(409).json({
          error: `${config.spotify.deviceName} isn't playing right now — start music on the jukebox or Spotify first.`
        });
        return;
      }
      throw error;
    }

    const updatedRateLimit = guestQueue.recordQueuedTrack({
      guestKey,
      trackId: parsed.trackId,
      requestedBy
    });
    events.emit("guest-queue", {
      trackId: parsed.trackId,
      trackName,
      requestedBy
    });
    res.json({
      ok: true,
      requestedBy,
      rateLimit: updatedRateLimit
    });
  } catch (error) {
    next(error);
  }
});
app.put("/api/player/transfer-to-device", route(async () => spotify.transferToDevice()));
app.put("/api/player/transfer-to-pi", route(async () => spotify.transferToDevice()));
app.put("/api/player/play", route(async (req) => spotify.play(req.body || {}), true));
app.put("/api/player/pause", route(async () => spotify.pause(), true));
app.post("/api/player/next", route(async () => spotify.next(), true));
app.post("/api/player/previous", route(async () => spotify.previous(), true));
app.post("/api/player/radio", route(async (req) => spotify.startSongRadio(req.body || {}), true));
app.post("/api/player/seek", route(async (req) => spotify.seek(safeInt(req.body.positionMs)), true));
app.post("/api/player/shuffle", route(async (req) => spotify.shuffle(req.body.state), true));
app.post("/api/player/repeat", route(async (req) => spotify.repeat(req.body.state), true));
app.post("/api/player/volume", route(async (req) => spotify.volume(safeVolume(req.body.percent)), true));

app.put("/api/tracks/:id/saved", route(async (req) => spotify.saveTrack(req.params.id)));
app.delete("/api/tracks/:id/saved", route(async (req) => spotify.removeTrack(req.params.id)));

app.get("/api/browse/home", route(async () => spotify.browseHome()));
app.get("/api/browse/playlists", route(async () => spotify.browsePlaylists()));
app.get("/api/search", route(async (req) => spotify.search(String(req.query.q || ""), String(req.query.type || "track,album,playlist,artist"))));
app.get("/api/playlists/:id", route(async (req) => spotify.playlist(req.params.id)));
app.get("/api/albums/:id", route(async (req) => spotify.album(req.params.id)));
app.get("/api/artists/:id", route(async (req) => spotify.artistDetail(req.params.id)));

async function handleConnectDeviceEvent(req, res, next) {
  if (!isLocalRequest(req)) {
    res.status(403).json({ error: "Connect device events are only accepted locally." });
    return;
  }
  try {
    const body = req.body || {};
    if (body.PLAYER_EVENT) {
      console.log(`connect-device event: ${body.PLAYER_EVENT}`);
    }
    events.emit("connect-device", body);
    events.emit("raspotify", body);
    if (shouldSyncPlayerState(body.PLAYER_EVENT)) {
      try {
        const state = guestQueue.enrichState(await spotify.getState());
        events.emit("player-state", state);
      } catch (error) {
        console.error("connect-device player-state sync failed:", error.message);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}

app.post("/api/connect-device/event", handleConnectDeviceEvent);
app.post("/api/raspotify/event", handleConnectDeviceEvent);

function shouldSyncPlayerState(event) {
  return (
    event === "changed" ||
    event === "change" ||
    event === "track_changed" ||
    event === "playing" ||
    event === "paused" ||
    event === "stopped" ||
    event === "start" ||
    event === "stop" ||
    event === "started" ||
    event === "preloading"
  );
}

app.get("/api/events", (req, res) => {
  const disconnect = events.connect(res);
  req.on("close", disconnect);
});

if (process.env.NODE_ENV !== "development") {
  const dist = path.join(__dirname, "..", "dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((error, _req, res, _next) => {
  const status = error instanceof SpotifyError ? error.status || 500 : 500;
  console.error(error);
  res.status(status).json({
    error: spotifyErrorMessage(error),
    details: process.env.NODE_ENV === "development" ? error.body || null : null
  });
});

function isLocalRequest(req) {
  const address = req.socket?.remoteAddress || "";
  return (
    address === "127.0.0.1" ||
    address === "::1" ||
    address === "::ffff:127.0.0.1"
  );
}

app.listen(config.port, config.host, () => {
  console.log(`Spotify kiosk listening on http://${config.host}:${config.port}`);
  spotify.isAuthenticated().then((authenticated) => {
    if (authenticated) return spotify.syncConnectToken();
    return false;
  }).catch(() => {});
});

function route(handler, emitPlayer = false) {
  return async (req, res, next) => {
    try {
      const data = await handler(req);
      if (emitPlayer) events.emit("player-command", {});
      res.json(data ?? { ok: true });
    } catch (error) {
      next(error);
    }
  };
}

function safeInt(value) {
  const int = Number(value);
  if (!Number.isFinite(int) || int < 0) return 0;
  return Math.round(int);
}

function safeVolume(value) {
  const int = safeInt(value);
  return Math.max(0, Math.min(100, int));
}

function resolveGuestUrl(req) {
  const requestOrigin = req?.get?.("host") ? `${req.protocol}://${req.get("host")}` : "";
  const base = config.guest.baseUrl || requestOrigin || config.publicBaseUrl;
  return `${base.replace(/\/+$/, "")}/guest`;
}

function summarizeGuestTrack(track, { isPlaying } = {}) {
  if (!track) return null;
  const images = track.album?.images || track.images || [];
  const sorted = [...images].sort((a, b) => (b.width || 0) - (a.width || 0));
  const thumb = sorted.find((img) => (img.width || 0) <= 320) || sorted[0] || null;
  return {
    id: track.id || null,
    uri: track.uri || null,
    name: track.name || "",
    artists: (track.artists || []).map((artist) => artist?.name).filter(Boolean).join(", "),
    album: track.album?.name || "",
    durationMs: Number(track.duration_ms || 0),
    image: thumb?.url || null,
    explicit: Boolean(track.explicit),
    requestedBy: track.requestedBy || null,
    ...(isPlaying !== undefined ? { isPlaying } : {})
  };
}

function summarizeGuestQueue(queue, currentId) {
  const seen = new Set();
  const items = [];
  for (const track of queue || []) {
    if (!track?.id || seen.has(track.id)) continue;
    if (currentId && track.id === currentId) continue;
    seen.add(track.id);
    items.push(summarizeGuestTrack(track));
    if (items.length >= 15) break;
  }
  return items;
}

function formatRetryWait(ms) {
  const seconds = Math.max(1, Math.ceil(Number(ms || 0) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} min`;
}
