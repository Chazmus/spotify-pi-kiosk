import crypto from "node:crypto";
import path from "node:path";
import { spotifyScopes } from "../config.js";
import { resolveGuestUrl } from "./helpers.js";

export function registerAuthRoutes(app, { config, spotify, tokenStore, events }) {
  const authStates = new Set();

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
          url: resolveGuestUrl(req, config),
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
}
