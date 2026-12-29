import { extractPlaylistId } from "./playlistRecency.js";

export function dedupeById(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export async function fetchAllUserPlaylists(
  request,
  { limit = 50, maxPages = 10 } = {}
) {
  const collected = [];
  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * limit;
    const data = await request(`/me/playlists?limit=${limit}&offset=${offset}`);
    const items = (data?.items || []).filter(Boolean);
    collected.push(...items);
    if (!data?.next || items.length < limit) break;
  }
  return dedupeById(collected);
}

export async function fetchNormalizedPlaylist(
  request,
  id,
  { limit = 100, maxPages = 5 } = {}
) {
  const encodedId = encodeURIComponent(id);
  const data = await request(`/playlists/${encodedId}`);
  const paging = data?.items || data?.tracks || null;
  if (!paging) return data;

  const rows = [...(paging.items || [])];
  let nextUrl = paging.next || null;
  for (let page = 1; page < maxPages && nextUrl; page += 1) {
    try {
      const nextPage = await request(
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

export function extractRecentPlaylistContexts(recent, isExcluded = () => false) {
  return (recent?.items || [])
    .map((row) => ({
      id: extractPlaylistId(row?.context?.uri),
      playedAtMs: Date.parse(row?.played_at || "")
    }))
    .filter((entry) => entry.id && !isExcluded(entry.id));
}
