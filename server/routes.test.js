import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { GuestQueueManager } from "./guestQueue.js";
import { SpotifyError } from "./spotifyClient.js";

describe("HTTP routes", () => {
  let server;

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  async function startTestApp(overrides = {}) {
    const config = {
      publicBaseUrl: "http://127.0.0.1:4928",
      spotify: {
        clientId: "id",
        clientSecret: "secret",
        redirectUri: "http://127.0.0.1:4928/api/auth/callback",
        deviceName: "Kitchen Speaker",
        radioPlaylistId: "",
        radioPlaylistName: "Kitchen Jukebox Radio"
      },
      deviceHint: { enabled: true, intervalMs: 300000 },
      virtualKeyboard: { enabled: false },
      guest: {
        enabled: true,
        baseUrl: "http://192.168.1.50:4928",
        rateLimitMax: 1,
        rateLimitWindowMs: 600000
      },
      ...overrides.config
    };

    const spotify = {
      configured: true,
      isAuthenticated: vi.fn(async () => true),
      hasRadioScopes: vi.fn(async () => true),
      getState: vi.fn(async () => null),
      getQueue: vi.fn(async () => ({ queue: [] })),
      search: vi.fn(async () => ({
        tracks: {
          items: [
            {
              id: "t1",
              uri: "spotify:track:t1",
              name: "Digital Love",
              artists: [{ name: "Daft Punk" }],
              album: { name: "Discovery", images: [{ url: "https://img/300.jpg", width: 300 }] },
              duration_ms: 298000,
              explicit: false
            }
          ]
        }
      })),
      addToQueue: vi.fn(async () => {}),
      transferToDevice: vi.fn(async () => ({ id: "dev-1", name: "Kitchen Speaker" })),
      ...overrides.spotify
    };

    const events = {
      emit: vi.fn(),
      connect: vi.fn(() => () => {})
    };

    const tokenStore = { clear: vi.fn(async () => {}) };
    const guestQueue =
      overrides.guestQueue ||
      new GuestQueueManager({
        maxRequests: config.guest.rateLimitMax,
        windowMs: config.guest.rateLimitWindowMs
      });

    const app = createApp({
      config,
      spotify,
      tokenStore,
      guestQueue,
      events,
      serveStatic: false
    });

    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();
    return { baseUrl: `http://127.0.0.1:${port}`, spotify, events, guestQueue };
  }

  it("returns health status", async () => {
    const { baseUrl } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, configured: true });
  });

  it("returns JSON 404 for removed legacy routes and unknown API paths", async () => {
    const { baseUrl } = await startTestApp();

    const transferPi = await fetch(`${baseUrl}/api/player/transfer-to-pi`, { method: "PUT" });
    expect(transferPi.status).toBe(404);
    expect(await transferPi.json()).toEqual({ error: "Not found" });

    const raspotifyEvent = await fetch(`${baseUrl}/api/raspotify/event`, { method: "POST" });
    expect(raspotifyEvent.status).toBe(404);
    expect(await raspotifyEvent.json()).toEqual({ error: "Not found" });

    const unknown = await fetch(`${baseUrl}/api/unknown`);
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: "Not found" });
  });

  it("summarizes guest search results with limit 10", async () => {
    const { baseUrl, spotify } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/guest/search?q=daft`);
    expect(res.status).toBe(200);
    expect(spotify.search).toHaveBeenCalledWith("daft", "track", 10);
    expect(await res.json()).toEqual({
      tracks: [
        {
          id: "t1",
          uri: "spotify:track:t1",
          name: "Digital Love",
          artists: "Daft Punk",
          album: "Discovery",
          durationMs: 298000,
          image: "https://img/300.jpg",
          explicit: false,
          requestedBy: null
        }
      ]
    });
  });

  it("validates, handles inactive device, attributes, deduplicates, and rate-limits POST /api/guest/queue", async () => {
    const addToQueue = vi.fn(async () => {});
    const { baseUrl, events } = await startTestApp({
      spotify: { addToQueue }
    });

    const invalid = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uri: "spotify:playlist:123" })
    });
    expect(invalid.status).toBe(400);

    addToQueue.mockRejectedValueOnce(new SpotifyError("No active device", { status: 404 }));
    const inactive = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Guest-Id": "guest-a" },
      body: JSON.stringify({ uri: "spotify:track:abc123", guestName: "Sam", trackName: "One" })
    });
    expect(inactive.status).toBe(409);

    const ok = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Guest-Id": "guest-a" },
      body: JSON.stringify({ uri: "spotify:track:abc123", guestName: "Sam", trackName: "One" })
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, requestedBy: "Sam" });
    expect(events.emit).toHaveBeenCalledWith("guest-queue", {
      trackId: "abc123",
      trackName: "One",
      requestedBy: "Sam"
    });

    const dup = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Guest-Id": "guest-b" },
      body: JSON.stringify({ uri: "spotify:track:abc123", guestName: "Jo" })
    });
    expect(dup.status).toBe(409);

    const limited = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Guest-Id": "guest-a" },
      body: JSON.stringify({ uri: "spotify:track:def456", guestName: "Sam" })
    });
    expect(limited.status).toBe(429);
  });

  it("disables guest status and queue endpoints when guest mode is disabled", async () => {
    const { baseUrl } = await startTestApp({
      config: {
        publicBaseUrl: "http://127.0.0.1:4928",
        spotify: {
          clientId: "id",
          clientSecret: "secret",
          redirectUri: "http://127.0.0.1:4928/api/auth/callback",
          deviceName: "Kitchen Speaker",
          radioPlaylistId: "",
          radioPlaylistName: "Kitchen Jukebox Radio"
        },
        deviceHint: { enabled: true, intervalMs: 300000 },
        virtualKeyboard: { enabled: false },
        guest: {
          enabled: false,
          baseUrl: "",
          rateLimitMax: 3,
          rateLimitWindowMs: 600000
        }
      }
    });

    const status = await fetch(`${baseUrl}/api/guest/status`);
    expect(status.status).toBe(404);

    const queue = await fetch(`${baseUrl}/api/guest/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uri: "spotify:track:abc123" })
    });
    expect(queue.status).toBe(404);
  });

  it("returns 409 on POST /api/player/queue when no device is active", async () => {
    const { baseUrl } = await startTestApp({
      spotify: {
        addToQueue: vi.fn(async () => {
          throw new SpotifyError("No active device", { status: 404 });
        })
      }
    });

    const res = await fetch(`${baseUrl}/api/player/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uri: "spotify:track:abc123" })
    });
    expect(res.status).toBe(409);
  });

  it("invokes transferToDevice on PUT /api/player/transfer-to-device", async () => {
    const { baseUrl, spotify } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/player/transfer-to-device`, { method: "PUT" });
    expect(res.status).toBe(200);
    expect(spotify.transferToDevice).toHaveBeenCalledTimes(1);
    expect(await res.json()).toEqual({ id: "dev-1", name: "Kitchen Speaker" });
  });
});
