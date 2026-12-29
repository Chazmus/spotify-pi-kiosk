export function largestImage(images) {
  return [...(images || [])].sort((a, b) => (b.width || 0) - (a.width || 0))[0] || null;
}

export function artists(item) {
  return item?.artists?.map((a) => a.name).join(", ") || "";
}

export function readableType(item) {
  if (!item) return "";
  return item.type ? item.type[0].toUpperCase() + item.type.slice(1) : "";
}

export function readableContextType(type) {
  if (type === "playlist_v2") return "playlist";
  if (type === "show") return "podcast";
  if (type === "collection") return "your library";
  return type || "Spotify";
}

export function contextName(player, item) {
  if (player?.context_label?.name) {
    return player.context_label;
  }

  const type = readableContextType(player?.context?.type);
  if (type === "album" && item?.album?.name) {
    return { type: "album", name: item.album.name };
  }
  if (type === "artist") {
    const name = artists(item);
    if (name) return { type: "artist", name };
  }
  if (type === "playlist") {
    return { type: "playlist", name: "Playlist" };
  }
  if (type === "podcast") {
    return { type: "podcast", name: item?.name || "Podcast" };
  }
  if (type === "your library") {
    return { type: "your library", name: "Liked Songs" };
  }

  return { type: type || "Spotify", name: player?.device?.name || "Spotify" };
}

export function formatMs(ms = 0) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function formatShortWait(ms) {
  const seconds = Math.max(1, Math.ceil(Number(ms || 0) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes}m`;
}
