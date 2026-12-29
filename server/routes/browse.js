import { createRoute } from "./helpers.js";

export function registerBrowseRoutes(app, { spotify, events }) {
  const route = createRoute(events);

  app.get("/api/browse/home", route(async () => spotify.browseHome()));
  app.get("/api/browse/playlists", route(async () => spotify.browsePlaylists()));
  app.get(
    "/api/search",
    route(async (req) =>
      spotify.search(
        String(req.query.q || ""),
        String(req.query.type || "track,album,playlist,artist")
      )
    )
  );
  app.get("/api/playlists/:id", route(async (req) => spotify.playlist(req.params.id)));
  app.get("/api/albums/:id", route(async (req) => spotify.album(req.params.id)));
  app.get("/api/artists/:id", route(async (req) => spotify.artistDetail(req.params.id)));
}
