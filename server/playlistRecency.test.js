import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PlaylistRecencyStore,
  extractPlaylistId,
  sortPlaylists
} from "./playlistRecency.js";

describe("extractPlaylistId", () => {
  it("extracts standard and legacy playlist URIs", () => {
    expect(extractPlaylistId("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M")).toBe(
      "37i9dQZF1DXcBWIGoYBM5M"
    );
    expect(extractPlaylistId("spotify:user:alice:playlist:abc123XYZ")).toBe(
      "abc123XYZ"
    );
  });

  it("returns null for non-playlist URIs and empty values", () => {
    expect(extractPlaylistId("spotify:album:12345")).toBeNull();
    expect(extractPlaylistId("")).toBeNull();
    expect(extractPlaylistId(null)).toBeNull();
  });
});

describe("sortPlaylists", () => {
  it("puts recently played playlists first descending and preserves remaining order", () => {
    const playlists = [
      { id: "p1", name: "First" },
      null,
      { id: "p2", name: "Second" },
      { id: "p3", name: "Third" },
      { id: "p4", name: "Fourth" }
    ];
    const sorted = sortPlaylists(playlists, { p3: 2000, p2: 5000 });
    expect(sorted.map((p) => p.id)).toEqual(["p2", "p3", "p1", "p4"]);
  });
});

describe("PlaylistRecencyStore", () => {
  it("persists, reloads, throttles rapid updates, and merges recordMany", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "playlist-recency-"));
    const filePath = path.join(tmpDir, "playlist-recency.json");
    try {
      const store = new PlaylistRecencyStore(filePath);
      expect(await store.read()).toEqual({});

      expect(await store.record("p1", 100_000)).toBe(true);
      // Within 60s throttle window — should skip write.
      expect(await store.record("p1", 130_000)).toBe(false);
      expect(await store.record("p1", 165_000)).toBe(true);

      const changed = await store.recordMany([
        { id: "p1", playedAtMs: 120_000 },
        { id: "p2", playedAtMs: 200_000 },
        { id: null, playedAtMs: 300_000 }
      ]);
      expect(changed).toBe(true);

      const reloaded = new PlaylistRecencyStore(filePath);
      expect(await reloaded.read()).toEqual({ p1: 165_000, p2: 200_000 });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
