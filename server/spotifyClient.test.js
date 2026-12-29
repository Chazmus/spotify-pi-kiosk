import { describe, expect, it, vi } from "vitest";
import { SpotifyClient, SpotifyError, spotifyErrorMessage } from "./spotifyClient.js";

describe("SpotifyClient", () => {
  it("refreshes expired tokens and preserves the refresh token", async () => {
    const store = memoryStore({
      refresh_token: "refresh",
      access_token: "old",
      expires_at: 1
    });
    const fetchImpl = vi.fn(async (url, options = {}) => {
      if (String(url).includes("accounts.spotify.com")) {
        return response({ access_token: "new", expires_in: 3600 });
      }
      if (String(url).includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      if (String(url).includes("/me/player/pause") && options.method === "PUT") {
        return response(null, 204);
      }
      return response(null, 204);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: store,
      fetchImpl
    });

    await client.pause();

    expect(store.value.access_token).toBe("new");
    expect(store.value.refresh_token).toBe("refresh");
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/me/player/pause?device_id=pi-device"),
      expect.objectContaining({ method: "PUT" })
    );
  });

  it("transfers playback before starting a track on the Pi", async () => {
    const calls = [];
    const store = memoryStore({
      refresh_token: "refresh",
      access_token: "access",
      expires_at: Date.now() + 100000
    });
    const fetchImpl = vi.fn(async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      return response(null, 204);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: store,
      fetchImpl
    });

    await client.play({ uri: "spotify:track:123" });

    expect(calls.some((call) => call.url.endsWith("/me/player"))).toBe(true);
    expect(calls.some((call) => call.url.includes("/me/player/play?device_id=pi-device"))).toBe(true);
  });

  it("adds artist images to playback state for the backdrop", async () => {
    const store = memoryStore({
      refresh_token: "refresh",
      access_token: "access",
      expires_at: Date.now() + 100000
    });
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      if (String(url).includes("device_id=pi-device")) {
        return response({
          item: {
            artists: [{ id: "artist-1", name: "Sinatra" }],
            album: { images: [{ url: "https://album.jpg", width: 640 }] }
          }
        });
      }
      if (String(url).includes("/artists/artist-1")) {
        return response({
          images: [{ url: "https://artist.jpg", width: 640 }]
        });
      }
      return response(null, 204);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: store,
      fetchImpl
    });

    const state = await client.getState();

    expect(state.item.artists[0].images[0].url).toBe("https://artist.jpg");
    expect(fetchImpl.mock.calls.some(([callUrl]) =>
      String(callUrl).includes("device_id=pi-device")
    )).toBe(true);
  });

  it("targets pause commands at the Pi device", async () => {
    const store = memoryStore({
      refresh_token: "refresh",
      access_token: "access",
      expires_at: Date.now() + 100000,
      deviceCachePath: ""
    });
    const fetchImpl = vi.fn(async (url, options = {}) => {
      if (String(url).includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      if (String(url).includes("/me/player/pause") && options.method === "PUT") {
        return response(null, 204);
      }
      return response(null, 204);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: store,
      fetchImpl
    });

    await client.pause();

    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/me/player/pause?device_id=pi-device"),
      expect.objectContaining({ method: "PUT" })
    );
  });

  it("paginates playlists, sorts by recently played context, caps home at 20, and returns all in browsePlaylists", async () => {
    const page1 = Array.from({ length: 50 }, (_, idx) => ({
      id: `p${idx + 1}`,
      name: `Playlist ${idx + 1}`
    }));
    const page2 = [
      { id: "p51", name: "Playlist 51" },
      { id: "p52", name: "Playlist 52" }
    ];
    const fetchImpl = vi.fn(async (url) => {
      const target = String(url);
      if (target.includes("/me/playlists?limit=50&offset=0")) {
        return response({ items: page1, next: "https://api.spotify.com/v1/me/playlists?offset=50" });
      }
      if (target.includes("/me/playlists?limit=50&offset=50")) {
        return response({ items: page2, next: null });
      }
      if (target.includes("/me/player/recently-played?limit=50")) {
        return response({
          items: [
            { played_at: "2026-12-28T07:00:00Z", context: { type: "playlist", uri: "spotify:playlist:p52" } },
            { played_at: "2026-12-28T06:00:00Z", context: { type: "album", uri: "spotify:album:a1" } },
            { played_at: "2026-12-28T05:00:00Z", context: { type: "playlist", uri: "spotify:playlist:p10" } }
          ]
        });
      }
      if (target.includes("/me/top/tracks")) return response({ items: [] });
      if (target.includes("/me/top/artists")) return response({ items: [] });
      return response(null, 404);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000
      }),
      fetchImpl
    });

    const home = await client.browseHome();
    expect(home.playlists.total).toBe(52);
    expect(home.playlists.items).toHaveLength(20);
    expect(home.playlists.items[0].id).toBe("p52");
    expect(home.playlists.items[1].id).toBe("p10");
    expect(home.playlists.items[2].id).toBe("p1");

    const all = await client.browsePlaylists();
    expect(all.total).toBe(52);
    expect(all.items).toHaveLength(52);
    expect(all.items[0].id).toBe("p52");
    expect(all.items[1].id).toBe("p10");
  });

  it("queues a track on the target device and rejects non-track URIs", async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      return response(null, 204);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000
      }),
      fetchImpl
    });

    await client.addToQueue("spotify:track:abc123");

    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/me/player/queue?uri=spotify%3Atrack%3Aabc123&device_id=pi-device"),
      expect.objectContaining({ method: "POST" })
    );

    const callsBefore = fetchImpl.mock.calls.length;
    expect(() => client.addToQueue("spotify:playlist:123")).toThrow(SpotifyError);
    try {
      client.addToQueue("spotify:playlist:123");
    } catch (error) {
      expect(error.status).toBe(400);
    }
    expect(fetchImpl.mock.calls.length).toBe(callsBefore);
  });

  it("normalizes 2026 playlist items.item payloads and paginates beyond 100 tracks", async () => {
    const page1 = Array.from({ length: 100 }, (_, idx) => ({
      item: {
        id: `t-${idx + 1}`,
        name: `Track ${idx + 1}`,
        uri: `spotify:track:t${idx + 1}`
      },
      track: {}
    }));
    const page2 = [
      {
        item: {
          id: "t-101",
          name: "Track 101",
          uri: "spotify:track:t101"
        },
        track: {}
      },
      { item: null, track: null }
    ];
    const fetchImpl = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith("/playlists/pl-1")) {
        return response({
          id: "pl-1",
          name: "Big List",
          uri: "spotify:playlist:pl-1",
          items: {
            items: page1,
            total: 101,
            limit: 100,
            offset: 0,
            next: "https://api.spotify.com/v1/playlists/pl-1/items?offset=100&limit=100"
          }
        });
      }
      if (target.includes("/playlists/pl-1/items?offset=100&limit=100")) {
        return response({
          items: page2,
          total: 101,
          limit: 100,
          offset: 100,
          next: null
        });
      }
      return response(null, 404);
    });
    const client = new SpotifyClient({
      config: config(),
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000
      }),
      fetchImpl
    });

    const playlist = await client.playlist("pl-1");

    expect(playlist.tracks.items).toHaveLength(101);
    expect(playlist.tracks.items[0].track).toMatchObject({
      id: "t-1",
      name: "Track 1",
      uri: "spotify:track:t1"
    });
    expect(playlist.tracks.items[100].track).toMatchObject({
      id: "t-101",
      name: "Track 101",
      uri: "spotify:track:t101"
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/playlists/pl-1/items?offset=100&limit=100"),
      expect.any(Object)
    );
  });

  it("starts Song Radio via PUT /playlists/:id/items, disables repeat, labels state, and hides scratchpad playlist", async () => {
    const calls = [];
    const fetchImpl = vi.fn(async (url, options = {}) => {
      const target = String(url);
      calls.push({ url: target, method: options.method || "GET", body: options.body || null });
      if (target.includes("/me/player/devices")) {
        return response({ devices: [{ id: "pi-device", name: "raspotify (lofthub)" }] });
      }
      if (target.includes("/me/player?")) {
        return response({
          is_playing: true,
          repeat_state: "context",
          progress_ms: 42000,
          context: {
            type: "playlist",
            uri: calls.some((c) => c.url.includes("/me/player/play"))
              ? "spotify:playlist:radioPl123"
              : "spotify:playlist:normalPl123"
          },
          item: {
            id: "seed123",
            name: "Seed Song",
            uri: "spotify:track:seed123",
            duration_ms: 200000,
            artists: [{ id: "a1", name: "Artist" }]
          }
        });
      }
      if (target.includes("/me/tracks/contains")) {
        return response([false]);
      }
      if (target.includes("/artists/a1")) {
        return response({ images: [] });
      }
      if (target.includes("/playlists/normalPl123")) {
        return response({ name: "Normal Playlist" });
      }
      if (target.includes("/me/playlists?limit=50&offset=0")) {
        return response({
          items: [
            { id: "normalPl123", name: "Normal Playlist" },
            { id: "radioPl123", name: "Kitchen Jukebox Radio" }
          ],
          next: null
        });
      }
      if (target.includes("/me/player/recently-played")) {
        return response({ items: [] });
      }
      if (target.includes("/me/top/")) {
        return response({ items: [] });
      }
      return response(null, 204);
    });

    const client = new SpotifyClient({
      config: {
        ...config(),
        radioPlaylistId: "radioPl123",
        radioPlaylistName: "Kitchen Jukebox Radio",
        radioSyncDelayMs: 0
      },
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000,
        scope: "playlist-read-private playlist-modify-public playlist-modify-private"
      }),
      fetchImpl
    });

    const result = await client.startSongRadio();
    expect(result).toEqual({
      ok: true,
      seedTrack: "Seed Song",
      playlistId: "radioPl123"
    });

    const replaceCall = calls.find((c) => c.url.includes("/playlists/radioPl123/items"));
    expect(replaceCall).toMatchObject({ method: "PUT" });
    expect(JSON.parse(replaceCall.body)).toEqual({ uris: ["spotify:track:seed123"] });

    expect(calls.some((c) => c.url.includes("/me/player/repeat?state=off"))).toBe(true);

    const playCall = calls.find((c) => c.url.includes("/me/player/play?device_id=pi-device"));
    expect(JSON.parse(playCall.body)).toEqual({
      context_uri: "spotify:playlist:radioPl123",
      position_ms: 42700
    });

    const radioState = await client.getState();
    expect(radioState.context_label).toEqual({
      type: "song radio",
      name: "Seed Song"
    });

    const home = await client.browseHome();
    expect(home.playlists.items.map((p) => p.id)).toEqual(["normalPl123"]);

    const all = await client.browsePlaylists();
    expect(all.items.map((p) => p.id)).toEqual(["normalPl123"]);
  });

  it("rejects Song Radio with 403 when playlist-modify scopes are missing", async () => {
    const fetchImpl = vi.fn();
    const client = new SpotifyClient({
      config: {
        ...config(),
        radioPlaylistId: "radioPl123",
        radioPlaylistName: "Kitchen Jukebox Radio",
        radioSyncDelayMs: 0
      },
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000,
        scope: "playlist-read-private user-modify-playback-state"
      }),
      fetchImpl
    });

    await expect(client.startSongRadio({ uri: "spotify:track:abc" })).rejects.toMatchObject({
      status: 403
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

function config() {
  return {
    clientId: "id",
    clientSecret: "secret",
    redirectUri: "http://127.0.0.1/callback",
    deviceName: "raspotify (lofthub)",
    deviceCachePath: ""
  };
}

function memoryStore(value) {
  return {
    value,
    async read() {
      return this.value;
    },
    async write(next) {
      this.value = next;
    }
  };
}

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body ? JSON.stringify(body) : "")
  };
}

describe("artistDetail", () => {
  it("loads albums and top tracks together", async () => {
    const fetchImpl = vi.fn(async (url) => {
      const path = String(url);
      if (path.endsWith("/artists/a1")) {
        return response({ id: "a1", name: "Sinatra", uri: "spotify:artist:a1", images: [] });
      }
      if (path.includes("/artists/a1/albums")) {
        return response({
          items: [
            { id: "al-1", name: "Cycles", uri: "spotify:album:al-1" },
            { id: "al-1", name: "Cycles", uri: "spotify:album:al-1" }
          ]
        });
      }
      if (path.includes("/artists/a1/top-tracks")) {
        return response({
          tracks: [{ id: "t-1", name: "My Way", uri: "spotify:track:t-1" }]
        });
      }
      return response(null, 404);
    });
    const client = new SpotifyClient({
      config: { ...config(), market: "US" },
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000
      }),
      fetchImpl
    });

    const detail = await client.artistDetail("a1");

    expect(detail.name).toBe("Sinatra");
    expect(detail.albums).toHaveLength(1);
    expect(detail.topTracks).toHaveLength(1);
  });

  it("falls back to empty topTracks when /top-tracks returns 403", async () => {
    const fetchImpl = vi.fn(async (url) => {
      const path = String(url);
      if (path.endsWith("/artists/a1")) {
        return response({ id: "a1", name: "Sinatra", uri: "spotify:artist:a1", images: [] });
      }
      if (path.includes("/artists/a1/albums")) {
        return response({
          items: [
            { id: "al-1", name: "Cycles", uri: "spotify:album:al-1" },
            { id: "al-1", name: "Cycles", uri: "spotify:album:al-1" }
          ]
        });
      }
      if (path.includes("/artists/a1/top-tracks")) {
        return response({ error: { status: 403, message: "Forbidden" } }, 403);
      }
      return response(null, 404);
    });
    const client = new SpotifyClient({
      config: { ...config(), market: "US" },
      tokenStore: memoryStore({
        refresh_token: "refresh",
        access_token: "access",
        expires_at: Date.now() + 100000
      }),
      fetchImpl
    });

    const detail = await client.artistDetail("a1");

    expect(detail.name).toBe("Sinatra");
    expect(detail.albums).toHaveLength(1);
    expect(detail.topTracks).toEqual([]);
  });
});

describe("spotifyErrorMessage", () => {
  it("returns Spotify API messages for clients", () => {
    const error = new SpotifyError("Spotify API request failed", { status: 403 }, {
      error: { status: 403, message: "Player command failed: Restriction violated" }
    });
    expect(spotifyErrorMessage(error)).toBe("Player command failed: Restriction violated");
  });

  it("prefixes rate limit errors", () => {
    const error = new SpotifyError("Spotify API request failed", { status: 429 }, {
      error: { status: 429, message: "API rate limit exceeded" }
    });
    expect(spotifyErrorMessage(error)).toBe("Spotify rate limit: API rate limit exceeded");
  });
});
