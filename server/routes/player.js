import { parseTrackUri } from "../guestQueue.js";
import { SpotifyError } from "../spotifyClient.js";
import {
  createRoute,
  isLocalRequest,
  isNoActiveDeviceError,
  safeInt,
  safeVolume
} from "./helpers.js";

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

export function registerPlayerRoutes(app, { config, spotify, guestQueue, events }) {
  const route = createRoute(events);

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
        if (isNoActiveDeviceError(error)) {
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

  app.put("/api/player/transfer-to-device", route(async () => spotify.transferToDevice()));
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

  app.post("/api/connect-device/event", async (req, res, next) => {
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
  });

  app.get("/api/events", (req, res) => {
    const disconnect = events.connect(res);
    req.on("close", disconnect);
  });
}
