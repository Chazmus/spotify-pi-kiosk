import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBrowseRoutes } from "./routes/browse.js";
import { registerGuestRoutes } from "./routes/guest.js";
import { registerPlayerRoutes } from "./routes/player.js";
import { SpotifyError, spotifyErrorMessage } from "./spotifyClient.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({
  config,
  spotify,
  tokenStore,
  guestQueue,
  events,
  serveStatic = process.env.NODE_ENV !== "development"
}) {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  registerAuthRoutes(app, { config, spotify, tokenStore, events });
  registerPlayerRoutes(app, { config, spotify, guestQueue, events });
  registerBrowseRoutes(app, { spotify, events });
  registerGuestRoutes(app, { config, spotify, guestQueue, events });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  if (serveStatic) {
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

  return app;
}
