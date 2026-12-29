import { SpotifyError } from "./spotifyClient.js";

const TRACK_URI_PATTERN = /^spotify:track:([A-Za-z0-9]+)$/;

export function isRadioPlaylistMatch(
  playlistOrId,
  { radioPlaylistId = "", radioPlaylistName = "" } = {}
) {
  if (!playlistOrId) return false;
  if (typeof playlistOrId === "string") {
    return Boolean(radioPlaylistId && playlistOrId === radioPlaylistId);
  }
  if (radioPlaylistId && playlistOrId.id === radioPlaylistId) {
    return true;
  }
  const targetName = String(radioPlaylistName || "").trim().toLowerCase();
  const candidateName = String(playlistOrId.name || "").trim().toLowerCase();
  return Boolean(targetName && candidateName && candidateName === targetName);
}

export async function hasRadioModifyScopes(tokenStore) {
  const tokens = await tokenStore.read();
  const scopes = String(tokens?.scope || "")
    .split(/\s+/)
    .filter(Boolean);
  return (
    scopes.includes("playlist-modify-public") &&
    scopes.includes("playlist-modify-private")
  );
}

export async function resolveRadioPlaylist(client) {
  if (client.radioPlaylistId) return client.radioPlaylistId;
  const playlists = await client.getAllPlaylists();
  const match = playlists.find((playlist) => client.isRadioPlaylist(playlist));
  if (match?.id) {
    client.radioPlaylistId = match.id;
    return match.id;
  }
  return null;
}

export async function runSongRadio(
  client,
  { uri, name, positionMs } = {},
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
) {
  if (!(await client.hasRadioScopes())) {
    throw new SpotifyError(
      "Song Radio needs playlist permission — re-authorize Spotify to enable it.",
      { status: 403 }
    );
  }

  const currentState = await client.getState().catch(() => null);
  const trackUri = String(uri || currentState?.item?.uri || "").trim();
  const match = TRACK_URI_PATTERN.exec(trackUri);
  if (!match) {
    throw new SpotifyError("Only Spotify tracks can start Song Radio.", {
      status: 400
    });
  }
  const trackId = match[1];
  const trackName = String(name || currentState?.item?.name || "Song Radio").trim();

  const playlistId = await client.resolveRadioPlaylistId();
  if (!playlistId) {
    throw new SpotifyError(
      `Radio playlist not found: ${client.config.radioPlaylistName || "Kitchen Jukebox Radio"}`,
      { status: 404 }
    );
  }

  await client.request(`/playlists/${encodeURIComponent(playlistId)}/items`, {
    method: "PUT",
    body: JSON.stringify({ uris: [trackUri] })
  });

  const syncDelayMs = client.config.radioSyncDelayMs ?? 250;
  if (syncDelayMs > 0) {
    await sleepFn(syncDelayMs);
  }

  if (currentState?.repeat_state && currentState.repeat_state !== "off") {
    await client.repeat("off");
  }

  const resumeMs = Number.isFinite(positionMs)
    ? Math.max(0, Math.round(positionMs))
    : currentState?.item?.uri === trackUri && Number.isFinite(currentState?.progress_ms)
      ? Math.min(
          currentState.progress_ms + 700,
          Math.max(0, (currentState.item.duration_ms || 0) - 2000)
        )
      : 0;

  await client.play({
    contextUri: `spotify:playlist:${playlistId}`,
    positionMs: resumeMs
  });

  client.radioSeed = { trackId, trackName, startedAt: Date.now() };
  client.contextLabelCache.delete(`spotify:playlist:${playlistId}`);
  return { ok: true, seedTrack: trackName, playlistId };
}
