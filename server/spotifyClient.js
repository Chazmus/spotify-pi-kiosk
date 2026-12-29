import fs from "node:fs/promises";
import path from "node:path";
import {
  collectionContextName,
  normalizeContextType,
  parseSpotifyUri,
  readableContextType
} from "./contextLabel.js";
import { formatDeviceList, pickDevice } from "./deviceMatch.js";
import { syncConnectAccessToken } from "./connectTokenSync.js";
import {
  PlaylistRecencyStore,
  extractPlaylistId,
  sortPlaylists
} from "./playlistRecency.js";

const SPOTIFY_API = "https://api.spotify.com/v1";
const SPOTIFY_ACCOUNTS = "https://accounts.spotify.com/api/token";
const DEVICE_LOOKUP_ATTEMPTS = 5;
const DEVICE_LOOKUP_DELAY_MS = 400;

export class SpotifyError extends Error {
  constructor(message, response, body) {
    super(message);
    this.name = "SpotifyError";
    this.status = response?.status;
    this.body = body;
  }
}

export function spotifyErrorMessage(error) {
  if (!(error instanceof SpotifyError)) {
    return error?.message || "Unexpected error";
  }
  const spotifyMessage = error.body?.error?.message;
  if (spotifyMessage) {
    if (error.status === 429) return `Spotify rate limit: ${spotifyMessage}`;
    return spotifyMessage;
  }
  return error.message || "Spotify API request failed";
}

export class SpotifyClient {
  constructor({ config, tokenStore, fetchImpl = globalThis.fetch }) {
    this.config = config;
    this.tokenStore = tokenStore;
    this.fetch = fetchImpl;
    this.contextLabelCache = new Map();
    this.artistImageCache = new Map();
    this.trackSavedCache = new Map();
    this.playlistRecency = new PlaylistRecencyStore(config.playlistRecencyPath || "");
    this.playlistsCache = { items: null, fetchedAt: 0 };
    this.radioPlaylistId = config.radioPlaylistId || "";
    this.radioSeed = null;
  }

  get configured() {
    return Boolean(this.config.clientId && this.config.clientSecret);
  }

  async isAuthenticated() {
    const tokens = await this.tokenStore.read();
    return Boolean(tokens?.refresh_token);
  }

  async exchangeCode(code) {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: this.config.redirectUri
    });
    const tokens = await this.tokenRequest(body);
    await this.tokenStore.write(this.normalizeTokens(tokens));
    await this.syncConnectToken();
    return tokens;
  }

  async refresh() {
    const current = await this.tokenStore.read();
    if (!current?.refresh_token) {
      throw new SpotifyError("Spotify account is not authenticated");
    }
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: current.refresh_token
    });
    const next = await this.tokenRequest(body);
    const tokens = this.normalizeTokens({
      ...next,
      refresh_token: next.refresh_token || current.refresh_token
    });
    await this.tokenStore.write(tokens);
    return tokens;
  }

  async tokenRequest(body) {
    if (!this.configured) {
      throw new SpotifyError("Spotify client credentials are not configured");
    }
    const response = await this.fetch(SPOTIFY_ACCOUNTS, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${this.config.clientId}:${this.config.clientSecret}`
        ).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });
    const json = await readJson(response);
    if (!response.ok) {
      throw new SpotifyError("Spotify token request failed", response, json);
    }
    return json;
  }

  normalizeTokens(tokens) {
    return {
      ...tokens,
      expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000 - 60000
    };
  }

  async accessToken() {
    const tokens = await this.tokenStore.read();
    if (!tokens?.refresh_token) {
      throw new SpotifyError("Spotify account is not authenticated");
    }
    if (!tokens.access_token || Date.now() > Number(tokens.expires_at || 0)) {
      return (await this.refresh()).access_token;
    }
    return tokens.access_token;
  }

  async request(path, options = {}, retry = true) {
    const token = await this.accessToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };
    const response = await this.fetch(`${SPOTIFY_API}${path}`, {
      ...options,
      headers
    });
    if (response.status === 401 && retry) {
      await this.refresh();
      return this.request(path, options, false);
    }
    if (response.status === 204) return null;
    const json = await readJson(response);
    if (!response.ok) {
      throw new SpotifyError("Spotify API request failed", response, json);
    }
    return json;
  }

  async getQueue() {
    return this.request("/me/player/queue");
  }

  async getState() {
    let deviceId = await this.resolveDeviceId();
    let state = await this.requestPlayerState(deviceId);
    if (state === null) {
      const device = await this.getTargetDevice({ allowWake: false });
      const nextId = device?.id || null;
      if (nextId && nextId !== deviceId) {
        deviceId = nextId;
        state = await this.requestPlayerState(deviceId);
      }
    }
    if (state?.context?.type === "playlist" && state?.context?.uri) {
      this.recordPlaylistUri(state.context.uri);
    }
    const labeled = await this.withContextLabel(state);
    const withArt = await this.withArtistImages(labeled);
    return this.withTrackSaved(withArt);
  }

  async requestPlayerState(deviceId) {
    const params = new URLSearchParams({
      additional_types: "track,episode"
    });
    if (deviceId) params.set("device_id", deviceId);
    return this.request(`/me/player?${params}`);
  }

  async resolveDeviceId() {
    const cached = await this.readDeviceCache();
    if (cached?.id) return cached.id;
    const device = await this.getTargetDevice({ allowWake: false });
    return device?.id || null;
  }

  async playerRequest(path, options = {}) {
    let deviceId = await this.resolveDeviceId();
    if (!deviceId) {
      const device = await this.getTargetDevice({ allowWake: true });
      deviceId = device?.id || null;
    }
    if (!deviceId) {
      throw new SpotifyError(
        `Spotify device not found: ${this.config.deviceName}`
      );
    }
    const params = new URLSearchParams({ device_id: deviceId });
    const separator = path.includes("?") ? "&" : "?";
    return this.request(`${path}${separator}${params}`, options);
  }

  async withTrackSaved(state) {
    const id = state?.item?.id;
    if (!id || state.item.type === "episode") return state;

    let saved = this.trackSavedCache.get(id);
    if (saved === undefined) {
      try {
        const result = await this.request(
          `/me/tracks/contains?ids=${encodeURIComponent(id)}`
        );
        saved = Boolean(result?.[0]);
        this.trackSavedCache.set(id, saved);
      } catch (_error) {
        return state;
      }
    }

    return { ...state, item: { ...state.item, saved } };
  }

  async isTrackSaved(id) {
    if (this.trackSavedCache.has(id)) {
      return this.trackSavedCache.get(id);
    }
    const result = await this.request(
      `/me/tracks/contains?ids=${encodeURIComponent(id)}`
    );
    const saved = Boolean(result?.[0]);
    this.trackSavedCache.set(id, saved);
    return saved;
  }

  saveTrack(id) {
    this.trackSavedCache.set(id, true);
    return this.request(`/me/tracks?ids=${encodeURIComponent(id)}`, {
      method: "PUT"
    });
  }

  removeTrack(id) {
    this.trackSavedCache.set(id, false);
    return this.request(`/me/tracks?ids=${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  async withArtistImages(state) {
    const artistId = state?.item?.artists?.[0]?.id;
    if (!artistId) return state;

    let images = this.artistImageCache.get(artistId);
    if (!images) {
      try {
        const artist = await this.artist(artistId);
        images = artist?.images || null;
        if (images?.length) this.artistImageCache.set(artistId, images);
      } catch (_error) {
        images = null;
      }
    }

    if (!images?.length) return state;
    const artists = state.item.artists.map((artist, index) =>
      index === 0 ? { ...artist, images } : artist
    );
    return { ...state, item: { ...state.item, artists } };
  }

  async withContextLabel(state) {
    if (!state?.context?.uri) return state;
    const playlistId = extractPlaylistId(state.context.uri);
    if (playlistId && this.radioPlaylistId && playlistId === this.radioPlaylistId) {
      return {
        ...state,
        context_label: {
          type: "song radio",
          name:
            this.radioSeed?.trackName ||
            this.config.radioPlaylistName ||
            "Song Radio"
        }
      };
    }
    this.radioSeed = null;
    const label = await this.resolveContextLabel(state.context);
    return label ? { ...state, context_label: label } : state;
  }

  async resolveContextLabel(context) {
    const uri = context?.uri;
    if (!uri) return null;
    if (this.contextLabelCache.has(uri)) {
      return this.contextLabelCache.get(uri);
    }

    const type = readableContextType(context.type);
    let name = collectionContextName(uri);

    if (!name) {
      const resource = parseSpotifyUri(uri);
      const kind = normalizeContextType(resource?.kind || context.type);
      try {
        if (kind === "playlist" && resource?.id) {
          name = (await this.playlist(resource.id))?.name;
        } else if (kind === "album" && resource?.id) {
          name = (await this.album(resource.id))?.name;
        } else if (kind === "artist" && resource?.id) {
          name = (await this.artist(resource.id))?.name;
        }
      } catch (_error) {
        name = null;
      }
    }

    if (!name) return null;
    const label = { type, name };
    this.contextLabelCache.set(uri, label);
    return label;
  }

  async getDevices() {
    return this.request("/me/player/devices");
  }

  async getTargetDevice({ allowWake = true } = {}) {
    for (let attempt = 0; attempt < DEVICE_LOOKUP_ATTEMPTS; attempt += 1) {
      const data = await this.getDevices();
      const device = pickDevice(data?.devices, this.config.deviceName);
      if (device?.id) {
        await this.saveDeviceCache(device);
        return device;
      }
      if (attempt < DEVICE_LOOKUP_ATTEMPTS - 1) {
        await sleep(DEVICE_LOOKUP_DELAY_MS);
      }
    }

    const state = await this.requestPlayerState(null);
    const fromState = pickDevice(
      state?.device ? [state.device] : [],
      this.config.deviceName
    );
    if (fromState?.id) {
      await this.saveDeviceCache(fromState);
      return fromState;
    }

    const cached = await this.readDeviceCache();
    if (cached?.id) {
      return cached;
    }

    if (allowWake) {
      const woke = await this.syncConnectToken();
      if (woke) {
        return this.getTargetDevice({ allowWake: false });
      }
    }

    return null;
  }

  async transferToDevice({ play = false } = {}) {
    let device = await this.getTargetDevice();
    if (!device?.id) {
      const listed = (await this.getDevices())?.devices || [];
      throw new SpotifyError(
        `Spotify device not found: ${this.config.deviceName}. Available: ${formatDeviceList(listed)}`
      );
    }

    try {
      await this.request("/me/player", {
        method: "PUT",
        body: JSON.stringify({ device_ids: [device.id], play })
      });
      await this.saveDeviceCache(device);
      return device;
    } catch (error) {
      if (!(error instanceof SpotifyError) || error.status !== 404) {
        throw error;
      }
      device = await this.getTargetDevice({ allowWake: true });
      if (!device?.id) throw error;
      await this.request("/me/player", {
        method: "PUT",
        body: JSON.stringify({ device_ids: [device.id], play })
      });
      await this.saveDeviceCache(device);
      return device;
    }
  }

  async syncConnectToken() {
    try {
      const token = await this.accessToken();
      return syncConnectAccessToken(token, this.config.connectTokenPath);
    } catch (_error) {
      return false;
    }
  }

  async readDeviceCache() {
    if (!this.config.deviceCachePath) return null;
    try {
      const body = await fs.readFile(this.config.deviceCachePath, "utf8");
      const cached = JSON.parse(body);
      return cached?.id ? cached : null;
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  async saveDeviceCache(device) {
    if (!this.config.deviceCachePath || !device?.id) return;
    await fs.mkdir(path.dirname(this.config.deviceCachePath), {
      recursive: true,
      mode: 0o700
    });
    await fs.writeFile(
      this.config.deviceCachePath,
      JSON.stringify(
        { id: device.id, name: device.name, saved_at: Date.now() },
        null,
        2
      ),
      { mode: 0o600 }
    );
  }

  async play({ uri, contextUri, offset, positionMs } = {}) {
    const device = await this.transferToDevice({ play: false });
    const payload = {};
    if (contextUri) payload.context_uri = contextUri;
    if (uri) payload.uris = [uri];
    if (offset) payload.offset = offset;
    if (Number.isFinite(positionMs)) payload.position_ms = positionMs;
    await this.request(`/me/player/play?device_id=${encodeURIComponent(device.id)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    if (contextUri) {
      this.recordPlaylistUri(contextUri);
    }
    return device;
  }

  pause() {
    return this.playerRequest("/me/player/pause", { method: "PUT" });
  }

  next() {
    return this.playerRequest("/me/player/next", { method: "POST" });
  }

  previous() {
    return this.playerRequest("/me/player/previous", { method: "POST" });
  }

  seek(positionMs) {
    return this.playerRequest(`/me/player/seek?position_ms=${positionMs}`, {
      method: "PUT"
    });
  }

  shuffle(state) {
    return this.playerRequest(`/me/player/shuffle?state=${Boolean(state)}`, {
      method: "PUT"
    });
  }

  repeat(state) {
    return this.playerRequest(
      `/me/player/repeat?state=${encodeURIComponent(state)}`,
      { method: "PUT" }
    );
  }

  volume(percent) {
    return this.playerRequest(`/me/player/volume?volume_percent=${percent}`, {
      method: "PUT"
    });
  }

  addToQueue(uri) {
    if (!/^spotify:track:[A-Za-z0-9]+$/.test(String(uri || ""))) {
      throw new SpotifyError("Only Spotify tracks can be queued.", { status: 400 });
    }
    return this.playerRequest(`/me/player/queue?uri=${encodeURIComponent(uri)}`, {
      method: "POST"
    });
  }

  isRadioPlaylist(playlistOrId) {
    if (!playlistOrId) return false;
    if (typeof playlistOrId === "string") {
      return Boolean(this.radioPlaylistId && playlistOrId === this.radioPlaylistId);
    }
    if (this.radioPlaylistId && playlistOrId.id === this.radioPlaylistId) {
      return true;
    }
    const targetName = String(this.config.radioPlaylistName || "").trim().toLowerCase();
    const candidateName = String(playlistOrId.name || "").trim().toLowerCase();
    return Boolean(targetName && candidateName && candidateName === targetName);
  }

  async resolveRadioPlaylistId() {
    if (this.radioPlaylistId) return this.radioPlaylistId;
    const playlists = await this.getAllPlaylists();
    const match = playlists.find((playlist) => this.isRadioPlaylist(playlist));
    if (match?.id) {
      this.radioPlaylistId = match.id;
      return match.id;
    }
    return null;
  }

  async hasRadioScopes() {
    const tokens = await this.tokenStore.read();
    const scopes = String(tokens?.scope || "")
      .split(/\s+/)
      .filter(Boolean);
    return (
      scopes.includes("playlist-modify-public") &&
      scopes.includes("playlist-modify-private")
    );
  }

  async startSongRadio({ uri, name, positionMs } = {}) {
    if (!(await this.hasRadioScopes())) {
      throw new SpotifyError(
        "Song Radio needs playlist permission — re-authorize Spotify to enable it.",
        { status: 403 }
      );
    }

    const currentState = await this.getState().catch(() => null);
    const trackUri = String(uri || currentState?.item?.uri || "").trim();
    const match = /^spotify:track:([A-Za-z0-9]+)$/.exec(trackUri);
    if (!match) {
      throw new SpotifyError("Only Spotify tracks can start Song Radio.", {
        status: 400
      });
    }
    const trackId = match[1];
    const trackName = String(name || currentState?.item?.name || "Song Radio").trim();

    const playlistId = await this.resolveRadioPlaylistId();
    if (!playlistId) {
      throw new SpotifyError(
        `Radio playlist not found: ${this.config.radioPlaylistName || "Kitchen Jukebox Radio"}`,
        { status: 404 }
      );
    }

    await this.request(`/playlists/${encodeURIComponent(playlistId)}/items`, {
      method: "PUT",
      body: JSON.stringify({ uris: [trackUri] })
    });

    const syncDelayMs = this.config.radioSyncDelayMs ?? 250;
    if (syncDelayMs > 0) {
      await sleep(syncDelayMs);
    }

    if (currentState?.repeat_state && currentState.repeat_state !== "off") {
      await this.repeat("off");
    }

    const resumeMs = Number.isFinite(positionMs)
      ? Math.max(0, Math.round(positionMs))
      : currentState?.item?.uri === trackUri && Number.isFinite(currentState?.progress_ms)
        ? Math.min(
            currentState.progress_ms + 700,
            Math.max(0, (currentState.item.duration_ms || 0) - 2000)
          )
        : 0;

    await this.play({
      contextUri: `spotify:playlist:${playlistId}`,
      positionMs: resumeMs
    });

    this.radioSeed = { trackId, trackName, startedAt: Date.now() };
    this.contextLabelCache.delete(`spotify:playlist:${playlistId}`);
    return { ok: true, seedTrack: trackName, playlistId };
  }

  recordPlaylistUri(uri, playedAtMs = Date.now()) {
    const id = extractPlaylistId(uri);
    if (!id || this.isRadioPlaylist(id)) return;
    this.playlistRecency.record(id, playedAtMs).catch(() => {});
  }

  async recordRecentContexts(recent) {
    const entries = (recent?.items || [])
      .map((row) => ({
        id: extractPlaylistId(row?.context?.uri),
        playedAtMs: Date.parse(row?.played_at || "")
      }))
      .filter((entry) => entry.id && !this.isRadioPlaylist(entry.id));
    if (!entries.length) return;
    try {
      await this.playlistRecency.recordMany(entries);
    } catch (_error) {
      // Ignore persistence errors so home browsing still succeeds.
    }
  }

  async getAllPlaylists({ forceRefresh = false } = {}) {
    if (
      !forceRefresh &&
      this.playlistsCache.items &&
      Date.now() - this.playlistsCache.fetchedAt < 60_000
    ) {
      return this.playlistsCache.items;
    }
    const collected = [];
    const limit = 50;
    const maxPages = 10;
    for (let page = 0; page < maxPages; page += 1) {
      const offset = page * limit;
      const data = await this.request(`/me/playlists?limit=${limit}&offset=${offset}`);
      const items = (data?.items || []).filter(Boolean);
      collected.push(...items);
      if (!data?.next || items.length < limit) break;
    }
    const deduped = dedupeById(collected);
    this.playlistsCache = { items: deduped, fetchedAt: Date.now() };
    return deduped;
  }

  async browseHome() {
    const [allPlaylists, recent, topTracks, topArtists] = await Promise.all([
      this.getAllPlaylists({ forceRefresh: true }),
      this.request("/me/player/recently-played?limit=50"),
      this.request("/me/top/tracks?limit=12&time_range=medium_term"),
      this.request("/me/top/artists?limit=12&time_range=medium_term")
    ]);
    await this.recordRecentContexts(recent);
    const recency = await this.playlistRecency.read();
    const visiblePlaylists = allPlaylists.filter((playlist) => !this.isRadioPlaylist(playlist));
    const sorted = sortPlaylists(visiblePlaylists, recency);
    return {
      playlists: { items: sorted.slice(0, 20), total: sorted.length },
      recent: recent ? { ...recent, items: (recent.items || []).slice(0, 12) } : recent,
      topTracks,
      topArtists
    };
  }

  async browsePlaylists() {
    const allPlaylists = await this.getAllPlaylists();
    let recency = await this.playlistRecency.read();
    if (!Object.keys(recency).length) {
      try {
        const recent = await this.request("/me/player/recently-played?limit=50");
        await this.recordRecentContexts(recent);
        recency = await this.playlistRecency.read();
      } catch (_error) {
        // Proceed with current order if seeding fails.
      }
    }
    const visiblePlaylists = allPlaylists.filter((playlist) => !this.isRadioPlaylist(playlist));
    const sorted = sortPlaylists(visiblePlaylists, recency);
    return { items: sorted, total: sorted.length };
  }

  search(query, type = "track,album,playlist,artist", limit = 10) {
    const params = new URLSearchParams({ q: query, type, limit: String(limit) });
    return this.request(`/search?${params}`);
  }

  async playlist(id) {
    const encodedId = encodeURIComponent(id);
    const data = await this.request(`/playlists/${encodedId}`);
    const paging = data?.items || data?.tracks || null;
    if (!paging) return data;

    const rows = [...(paging.items || [])];
    const limit = 100;
    const maxPages = 5;
    let nextUrl = paging.next || null;
    for (let page = 1; page < maxPages && nextUrl; page += 1) {
      try {
        const nextPage = await this.request(
          `/playlists/${encodedId}/items?offset=${rows.length}&limit=${limit}`
        );
        const pageItems = nextPage?.items || [];
        rows.push(...pageItems);
        nextUrl = nextPage?.next && pageItems.length > 0 ? nextPage.next : null;
      } catch (_error) {
        break;
      }
    }

    const normalizedRows = rows
      .map((row) => {
        const track = row?.item || (row?.track?.uri ? row.track : null);
        if (!track) return null;
        return { ...row, track };
      })
      .filter(Boolean);

    return {
      ...data,
      tracks: {
        ...paging,
        items: normalizedRows
      }
    };
  }

  album(id) {
    return this.request(`/albums/${encodeURIComponent(id)}`);
  }

  artist(id) {
    return this.request(`/artists/${encodeURIComponent(id)}`);
  }

  async artistDetail(id) {
    const market = encodeURIComponent(this.config.market || "US");
    const artistId = encodeURIComponent(id);
    const [artist, albums, topTracks] = await Promise.all([
      this.artist(id),
      this.request(
        `/artists/${artistId}/albums?include_groups=album,single&limit=24&market=${market}`
      ),
      this.request(`/artists/${artistId}/top-tracks?market=${market}`)
    ]);
    return {
      ...artist,
      albums: dedupeById(albums?.items || []),
      topTracks: topTracks?.tracks || []
    };
  }
}

function dedupeById(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_error) {
    return { raw: text };
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
