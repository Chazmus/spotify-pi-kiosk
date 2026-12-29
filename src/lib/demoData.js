import { nextRepeat, safeVolumePercent, shouldOpenNowPlaying } from "./playerState.js";

export function demoConfig() {
  return {
    configured: true,
    authenticated: true,
    deviceName: "Kitchen Jukebox",
    deviceHint: { enabled: true, intervalMs: 300000 },
    guest: {
      enabled: true,
      url: "http://192.168.1.50:4928/guest",
      rateLimitMax: 3,
      rateLimitWindowMs: 600000
    },
    radio: {
      enabled: true,
      authorized: true
    }
  };
}

export function demoCommand(current, url, body) {
  const base = { ...demoPlayer(), ...current };
  if (url.includes("/pause")) return { ...base, is_playing: false };
  if (shouldOpenNowPlaying(url) && body?.uri) {
    const track = findDemoTrackByUri(body.uri);
    return { ...base, item: track, is_playing: true };
  }
  if (shouldOpenNowPlaying(url)) return { ...base, is_playing: true };
  if (url.includes("/shuffle")) return { ...base, shuffle_state: Boolean(body?.state) };
  if (url.includes("/repeat")) {
    return { ...base, repeat_state: body?.state || nextRepeat(base.repeat_state || "off") };
  }
  if (url.includes("/seek")) return { ...base, progress_ms: Number(body?.positionMs) || 0 };
  if (url.includes("/volume")) {
    return {
      ...base,
      device: { ...base.device, volume_percent: safeVolumePercent(body?.percent) }
    };
  }
  return base;
}

export function demoDetail(kind, id) {
  if (kind === "artists") return demoArtistDetail(id);
  if (kind === "albums") return demoAlbumDetail(id);
  if (kind === "playlists") {
    const playlist =
      demoHome().playlists.items.find((item) => item.id === id) ||
      demoHome().playlists.items[0];
    return {
      ...playlist,
      tracks: { items: demoQueue(null).map((track) => ({ track })) }
    };
  }
  return demoArtistDetail(id);
}

export function demoQueue(currentId) {
  const tracks = [
    demoTrack("q1", "Wave", "Lisa Ono", "Pretty World", "2000", ["#1a3a52", "#8cb4d8", "#f0e6d8"]),
    demoTrack("q2", "Dindi", "Lisa Ono", "Pretty World", "2000", ["#2a1f3d", "#9a7ab8", "#e8dfd0"]),
    demoTrack("q3", "Tea for Two", "Lisa Ono", "Dream", "1999", ["#142830", "#6a9ab0", "#ddd5c8"]),
    demoTrack("q4", "Sway", "Lisa Ono", "Dream", "1999", ["#301820", "#c07070", "#efe8dc"])
  ];
  return tracks.filter((track) => track.id !== currentId);
}

export function demoPlayer() {
  const artistColors = ["#091821", "#b08148", "#221927"];
  return {
    is_playing: true,
    progress_ms: 174000,
    shuffle_state: true,
    repeat_state: "off",
    context: { type: "playlist", uri: "spotify:playlist:demo-jazz" },
    context_label: { type: "playlist", name: "Late Night Jazz" },
    device: { name: "Kitchen Jukebox", volume_percent: 68 },
    item: {
      ...demoTrack("demo-way", "My Way Of Life", "Frank Sinatra", "Cycles", "1968", ["#051b24", "#b4834f", "#22192a"]),
      saved: false,
      artists: [{
        name: "Frank Sinatra",
        images: [demoImage("Frank Sinatra", artistColors)]
      }]
    }
  };
}

export function demoHome() {
  const owner = "Kitchen Jukebox";
  const playlists = [
    demoPlaylist("playlist-chill", "Chill Vibes", owner, ["#2a3d5c", "#6b8cae", "#d4e4f0"]),
    demoPlaylist("playlist-late-night", "Late Night Jazz", owner, ["#1a1a2e", "#16213e", "#0f3460"]),
    demoPlaylist("playlist-favorites", "Favorites", owner, ["#3d2c29", "#7d5a50", "#c9a88c"]),
    demoPlaylist("playlist-road-trip", "Road Trip", owner, ["#2d5016", "#7cb342", "#fff59d"]),
    demoPlaylist("playlist-workout", "Workout Mix", owner, ["#1a1a1a", "#e53935", "#ff7043"])
  ];
  const recentTracks = [
    demoRecent("recent-1", "Vacations", "Next Exit", "Changes", "2024", ["#bad5d8", "#6c422c", "#141216"]),
    demoRecent("recent-2", "Laufey", "From The Start", "Bewitched", "2023", ["#ead0b0", "#45312b", "#111"]),
    demoRecent("recent-3", "The Marias", "No One Noticed", "Submarine", "2024", ["#95b6e9", "#231b2c", "#eef2d9"]),
    demoRecent("recent-4", "Bryant Barnes", "Adore You", "Vanity", "2024", ["#1c1b1c", "#785c47", "#cbbda6"]),
    demoRecent("recent-5", "beabadoobee", "Beaches", "This Is How Tomorrow Moves", "2024", ["#c7e4ef", "#5f7a84", "#f4f0d7"])
  ];
  const topTracks = [
    demoTrack("top-1", "Discover Weekly", "Spotify", "Your shortcut to hidden gems", "2026", ["#ff543d", "#111", "#a25bfd"]),
    demoTrack("top-2", "Daily Mix 01", "Bryant Barnes, Rocco", "Made For", "2026", ["#262018", "#6a795d", "#32e7d3"]),
    demoTrack("top-3", "Daily Mix 02", "d4vd, The Marias", "Made For", "2026", ["#f4f2e6", "#252a22", "#d7ff42"]),
    demoTrack("top-4", "Daily Mix 03", "LE SSERAFIM, NMIXX", "Made For", "2026", ["#cfedf2", "#ff523d", "#8bcae1"]),
    demoTrack("top-5", "Daily Mix 04", "Anthony Lazaro, Laufey", "Made For", "2026", ["#171717", "#db8bb8", "#efefef"])
  ];
  const artistsList = [
    demoArtist("artist-1", "Laufey", ["#a78be4", "#2b2541", "#f1d1b6"]),
    demoArtist("artist-2", "Frank Sinatra", ["#091821", "#b08148", "#221927"]),
    demoArtist("artist-3", "The Marias", ["#a8d1df", "#1f2630", "#f4e8d6"]),
    demoArtist("artist-4", "KATSEYE", ["#3450c9", "#f5d09b", "#111"])
  ];
  return {
    playlists: { items: playlists },
    recent: { items: recentTracks },
    topTracks: { items: topTracks },
    topArtists: { items: artistsList }
  };
}

function findDemoTrackByUri(uri) {
  const tracks = [demoPlayer().item, ...demoQueue(null)];
  return tracks.find((track) => track.uri === uri) || demoPlayer().item;
}

function demoAlbumItem(id, name, artist, year, colors) {
  return {
    id,
    name,
    type: "album",
    uri: `spotify:album:${id}`,
    release_date: year,
    artists: [{ name: artist }],
    images: [demoImage(name, colors)]
  };
}

function demoArtistDetail(id) {
  const artist =
    demoHome().topArtists.items.find((item) => item.id === id) ||
    demoArtist("artist-2", "Frank Sinatra", ["#091821", "#b08148", "#221927"]);
  const artistName = artist.name;
  const albums = [
    demoAlbumItem("album-cycles", "Cycles", artistName, "1968", ["#051b24", "#b4834f", "#22192a"]),
    demoAlbumItem("album-dream", "Dream", artistName, "1999", ["#142830", "#6a9ab0", "#ddd5c8"]),
    demoAlbumItem("album-pretty", "Pretty World", artistName, "2000", ["#1a3a52", "#8cb4d8", "#f0e6d8"])
  ];
  const topTracks = [
    demoTrack("sinatra-1", "My Way Of Life", artistName, "Cycles", "1968", ["#051b24", "#b4834f", "#22192a"]),
    demoTrack("sinatra-2", "Fly Me To The Moon", artistName, "It Might as Well Be Swing", "1964", ["#1a2744", "#c9a24d", "#22192a"]),
    demoTrack("sinatra-3", "The Way You Look Tonight", artistName, "Sinatra Sings...", "1962", ["#241018", "#9d7d5c", "#e8dfd0"])
  ];
  return {
    ...artist,
    genres: ["jazz", "vocal jazz", "swing"],
    albums,
    topTracks
  };
}

function demoAlbumDetail(id) {
  const artistDetail = demoArtistDetail("artist-2");
  const album = artistDetail.albums.find((item) => item.id === id) || artistDetail.albums[0];
  const tracks = artistDetail.topTracks.map((track) => ({
    ...track,
    album: { name: album.name, images: album.images }
  }));
  return { ...album, tracks: { items: tracks } };
}

function demoRecent(id, artist, name, album, year, colors) {
  return { played_at: id, track: demoTrack(id, name, artist, album, year, colors) };
}

function demoTrack(id, name, artist, album, year, colors) {
  return {
    id, name, type: "track",
    uri: `spotify:track:${id}`,
    duration_ms: 187000,
    artists: [{ name: artist }],
    album: { name: album, release_date: year, images: [demoImage(name, colors)] }
  };
}

function demoPlaylist(id, name, owner, colors) {
  return {
    id, name, type: "playlist",
    uri: `spotify:playlist:${id}`,
    owner: { display_name: owner },
    images: [demoImage(name, colors)]
  };
}

function demoArtist(id, name, colors) {
  return {
    id, name, type: "artist",
    uri: `spotify:artist:${id}`,
    images: [demoImage(name, colors)]
  };
}

function demoImage(label, [a, b, c]) {
  const short = label.split(" ").slice(0, 2).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="236" cy="58" r="74" fill="rgba(255,255,255,.1)"/><circle cx="62" cy="236" r="88" fill="rgba(0,0,0,.14)"/><text x="22" y="248" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="white">${escapeSvg(short)}</text></svg>`;
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    width: 300, height: 300
  };
}

function escapeSvg(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;"
  })[char]);
}
