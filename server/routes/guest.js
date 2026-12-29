import QRCode from "qrcode";
import {
  parseTrackUri,
  resolveGuestKey,
  sanitizeGuestName,
  sanitizeTrackName
} from "../guestQueue.js";
import { isNoActiveDeviceError, resolveGuestUrl } from "./helpers.js";

export function summarizeGuestTrack(track, { isPlaying } = {}) {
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

export function summarizeGuestQueue(queue, currentId) {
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

export function formatRetryWait(ms) {
  const seconds = Math.max(1, Math.ceil(Number(ms || 0) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} min`;
}

export function registerGuestRoutes(app, { config, spotify, guestQueue, events }) {
  app.get("/api/guest/qr.svg", async (req, res, next) => {
    if (!config.guest.enabled) {
      res.status(404).json({ error: "Guest queue is disabled." });
      return;
    }
    try {
      const svg = await QRCode.toString(resolveGuestUrl(req, config), {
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
        if (isNoActiveDeviceError(error)) {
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
}
