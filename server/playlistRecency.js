import fs from "node:fs/promises";
import path from "node:path";

const RECORD_THROTTLE_MS = 60_000;

export function extractPlaylistId(uri) {
  if (!uri || typeof uri !== "string") return null;
  const match = uri.match(/^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9]+)$/);
  return match ? match[1] : null;
}

export function sortPlaylists(playlists, recencyMap = {}) {
  const cleaned = (playlists || []).filter(Boolean);
  const recent = [];
  const remaining = [];

  for (const playlist of cleaned) {
    const playedAt = playlist?.id ? recencyMap?.[playlist.id] : undefined;
    if (Number.isFinite(playedAt) && playedAt > 0) {
      recent.push({ playlist, playedAt });
    } else {
      remaining.push(playlist);
    }
  }

  recent.sort((a, b) => b.playedAt - a.playedAt);
  return [...recent.map((entry) => entry.playlist), ...remaining];
}

export class PlaylistRecencyStore {
  constructor(filePath = "") {
    this.filePath = filePath;
    this.loaded = false;
    this.data = {};
  }

  async read() {
    if (this.loaded) return { ...this.data };
    this.loaded = true;
    if (!this.filePath) return {};
    try {
      const body = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        this.data = parsed;
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        this.data = {};
      }
    }
    return { ...this.data };
  }

  async record(playlistId, playedAtMs = Date.now()) {
    if (!playlistId || !Number.isFinite(playedAtMs) || playedAtMs <= 0) {
      return false;
    }
    await this.read();
    const prev = this.data[playlistId];
    if (Number.isFinite(prev) && playedAtMs <= prev + RECORD_THROTTLE_MS) {
      return false;
    }
    this.data[playlistId] = Math.round(playedAtMs);
    await this.persist();
    return true;
  }

  async recordMany(entries = []) {
    await this.read();
    let changed = false;
    for (const entry of entries) {
      const id = entry?.id;
      const playedAtMs = entry?.playedAtMs;
      if (!id || !Number.isFinite(playedAtMs) || playedAtMs <= 0) continue;
      const prev = Number.isFinite(this.data[id]) ? this.data[id] : 0;
      if (playedAtMs > prev) {
        this.data[id] = Math.round(playedAtMs);
        changed = true;
      }
    }
    if (changed) await this.persist();
    return changed;
  }

  async persist() {
    if (!this.filePath) return;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    await fs.writeFile(this.filePath, JSON.stringify(this.data, null, 2), {
      mode: 0o600
    });
  }
}
