import { SpotifyError, spotifyErrorMessage } from "../spotifyClient.js";

export function createRoute(events) {
  return function route(handler, emitPlayer = false) {
    return async (req, res, next) => {
      try {
        const data = await handler(req);
        if (emitPlayer) events.emit("player-command", {});
        res.json(data ?? { ok: true });
      } catch (error) {
        next(error);
      }
    };
  };
}

export function safeInt(value) {
  const int = Number(value);
  if (!Number.isFinite(int) || int < 0) return 0;
  return Math.round(int);
}

export function safeVolume(value) {
  const int = safeInt(value);
  return Math.max(0, Math.min(100, int));
}

export function isLocalRequest(req) {
  const address = req.socket?.remoteAddress || "";
  return (
    address === "127.0.0.1" ||
    address === "::1" ||
    address === "::ffff:127.0.0.1"
  );
}

export function resolveGuestUrl(req, config) {
  const requestOrigin = req?.get?.("host") ? `${req.protocol}://${req.get("host")}` : "";
  const base = config.guest.baseUrl || requestOrigin || config.publicBaseUrl;
  return `${base.replace(/\/+$/, "")}/guest`;
}

export function isNoActiveDeviceError(error) {
  return (
    error instanceof SpotifyError &&
    (error.status === 404 ||
      /not found|no active device/i.test(spotifyErrorMessage(error)))
  );
}
