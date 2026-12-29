export const UP_NEXT_WINDOW_MS = 15000;
export const UP_NEXT_MIN_DURATION_MS = 30000;

export function nextRepeat(state) {
  if (state === "off") return "context";
  if (state === "context") return "track";
  return "off";
}

export function shouldOpenNowPlaying(url) {
  return /\/play(?:$|\?)/.test(String(url || ""));
}

export function safeVolumePercent(value) {
  const int = Number(value);
  if (!Number.isFinite(int)) return 50;
  return Math.max(0, Math.min(100, Math.round(int)));
}

export function localPlayerRefreshDelays(payload) {
  const name = payload?.PLAYER_EVENT;
  if (name === "changed" || name === "change" || name === "track_changed") {
    return [400, 1200, 2500];
  }
  if (name === "playing" || name === "paused" || name === "stopped" || name === "start" || name === "stop") {
    return [500, 1500];
  }
  return [700, 1800];
}

export function localPlayerShouldShowNow(payload) {
  const name = payload?.PLAYER_EVENT;
  return (
    name === "playing" ||
    name === "start" ||
    name === "started" ||
    name === "changed" ||
    name === "change" ||
    name === "track_changed" ||
    name === "preloading"
  );
}

export function applyLocalPlayerHint(player, payload) {
  const event = payload?.PLAYER_EVENT;
  if (!event) return player;

  const base = player
    ? {
        ...player,
        item: player.item ? { ...player.item } : player.item,
        device: player.device ? { ...player.device } : player.device
      }
    : {
        is_playing: false,
        progress_ms: 0,
        item: null,
        shuffle_state: false,
        repeat_state: "off"
      };

  const positionMs = Number(payload.POSITION_MS);
  const progress_ms = Number.isFinite(positionMs) ? positionMs : base.progress_ms || 0;

  if (event === "playing" || event === "start" || event === "started") {
    return { ...base, is_playing: true, progress_ms };
  }
  if (event === "paused" || event === "pause") {
    return { ...base, is_playing: false, progress_ms };
  }
  if (event === "stopped" || event === "stop") {
    return { ...base, is_playing: false, progress_ms };
  }
  if (event === "changed" || event === "change" || event === "track_changed" || event === "preloading") {
    return { ...base, is_playing: true, progress_ms };
  }
  if (event === "volume_set") {
    const volume = Number(payload.VOLUME);
    if (!Number.isFinite(volume) || !base.device) return base;
    return {
      ...base,
      device: { ...base.device, volume_percent: Math.max(0, Math.min(100, volume)) }
    };
  }
  return base;
}

export function mergePlayerState(current, incoming, lastPlaybackAt, now = Date.now()) {
  if (incoming?.item) return incoming;
  if (incoming?.is_playing) return incoming;
  const graceMs = 8000;
  if (current?.item && now - lastPlaybackAt < graceMs) {
    return current;
  }
  return incoming;
}

export function applyPlayerOptimistic(player, url, body) {
  if (!player) return player;
  const next = { ...player, device: player.device ? { ...player.device } : undefined };

  if (url.includes("/pause")) {
    next.is_playing = false;
    return next;
  }
  if (shouldOpenNowPlaying(url)) {
    next.is_playing = true;
    return next;
  }
  if (url.includes("/shuffle")) {
    next.shuffle_state = Boolean(body?.state);
    return next;
  }
  if (url.includes("/repeat")) {
    next.repeat_state = body?.state || "off";
    return next;
  }
  if (url.includes("/seek")) {
    next.progress_ms = Number(body?.positionMs) || 0;
    return next;
  }
  if (url.includes("/volume") && next.device) {
    next.device.volume_percent = safeVolumePercent(body?.percent);
    return next;
  }
  return next;
}

export function normalizeQueueEntries(data, currentId) {
  const seen = new Set();
  const items = [];
  for (const track of data?.queue || []) {
    if (!track?.id || seen.has(track.id)) continue;
    if (currentId && track.id === currentId) continue;
    seen.add(track.id);
    items.push(track);
    if (items.length >= 15) break;
  }
  return items;
}

export function shouldShowUpNext({
  focusActive,
  isPlaying,
  repeat,
  deviceHintVisible,
  nextTrack,
  duration,
  progress
}) {
  if (!focusActive || !isPlaying || repeat === "track" || deviceHintVisible || !nextTrack) {
    return false;
  }
  if (!Number.isFinite(duration) || duration < UP_NEXT_MIN_DURATION_MS) {
    return false;
  }
  const remaining = Math.max(0, duration - Math.max(0, Number(progress) || 0));
  return remaining <= UP_NEXT_WINDOW_MS;
}
