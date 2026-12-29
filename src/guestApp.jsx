import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Disc3, Loader2, Plus, Search, X } from "lucide-react";
import { Toast } from "./components/Toast.jsx";
import { TrackRow } from "./components/TrackRow.jsx";
import { useToast } from "./hooks/useToast.js";
import { api } from "./lib/api.js";
import { formatMs, formatShortWait } from "./lib/format.js";

const GUEST_ID_STORAGE_KEY = "jukebox_guest_id";
const GUEST_NAME_STORAGE_KEY = "jukebox_guest_name";
const STATUS_POLL_MS = 8000;
const SEARCH_DEBOUNCE_MS = 350;

export function GuestApp() {
  const guestId = useMemo(() => loadOrCreateGuestId(), []);
  const [guestName, setGuestName] = useState(() => readStorage(GUEST_NAME_STORAGE_KEY) || "");
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [queueingUri, setQueueingUri] = useState("");
  const [queuedUris, setQueuedUris] = useState(() => new Set());
  const { toast: notice, showToast: showNotice, clearToast: clearNotice } = useToast({
    durationMs: 4000,
    errorDurationMs: 6000
  });
  const searchSeqRef = useRef(0);

  const guestHeaders = useCallback(() => ({
    "X-Guest-Id": guestId
  }), [guestId]);

  const refreshStatus = useCallback(async () => {
    try {
      const data = await api("/api/guest/status", {
        headers: guestHeaders()
      });
      setStatus(data);
    } catch (error) {
      setStatus((current) => current || { enabled: true, authenticated: false, queue: [], nowPlaying: null });
      showNotice(error.message, "error");
    } finally {
      setStatusLoading(false);
    }
  }, [guestHeaders, showNotice]);

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, STATUS_POLL_MS);
    return () => clearInterval(interval);
  }, [refreshStatus]);

  const runSearch = useCallback(async (rawQuery) => {
    const trimmed = String(rawQuery || "").trim();
    const reqId = ++searchSeqRef.current;
    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      setSearching(false);
      return;
    }
    setSearching(true);
    try {
      const data = await api(`/api/guest/search?q=${encodeURIComponent(trimmed)}`);
      if (reqId !== searchSeqRef.current) return;
      setResults(data?.tracks || []);
      setHasSearched(true);
    } catch (error) {
      if (reqId !== searchSeqRef.current) return;
      showNotice(error.message, "error");
    } finally {
      if (reqId === searchSeqRef.current) {
        setSearching(false);
      }
    }
  }, [showNotice]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setResults([]);
      setHasSearched(false);
      setSearching(false);
      return undefined;
    }
    const timer = setTimeout(() => runSearch(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, runSearch]);

  const handleNameChange = (event) => {
    const next = event.target.value.slice(0, 24);
    setGuestName(next);
    writeStorage(GUEST_NAME_STORAGE_KEY, next);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    runSearch(query);
  };

  const handleQueueTrack = async (track) => {
    if (!track?.uri || queueingUri) return;
    setQueueingUri(track.uri);
    try {
      const data = await api("/api/guest/queue", {
        method: "POST",
        headers: guestHeaders(),
        body: JSON.stringify({
          uri: track.uri,
          guestName: guestName.trim(),
          trackName: track.name
        })
      });
      setQueuedUris((prev) => {
        const next = new Set(prev);
        next.add(track.uri);
        return next;
      });
      if (data?.rateLimit) {
        setStatus((current) => (current ? { ...current, rateLimit: data.rateLimit } : current));
      }
      showNotice(`Queued ${track.name}`, "notice");
      refreshStatus();
    } catch (error) {
      if (error.payload?.rateLimit) {
        setStatus((current) =>
          current ? { ...current, rateLimit: error.payload.rateLimit } : current
        );
      }
      showNotice(error.message, "error");
    } finally {
      setQueueingUri("");
    }
  };

  const rateLimit = status?.rateLimit || null;
  const quotaExhausted = Boolean(rateLimit && rateLimit.remaining <= 0);
  const nowPlaying = status?.nowPlaying || null;
  const queue = status?.queue || [];

  return (
    <div className="guestShell">
      <div className="guestPage">
        <header className="guestHeader">
          <div>
            <p className="guestEyebrow">Guest Queue</p>
            <h1>{status?.deviceName || "Kitchen Jukebox"}</h1>
          </div>
          {rateLimit ? (
            <span className={`guestQuota ${quotaExhausted ? "is-empty" : ""}`}>
              {quotaExhausted
                ? `Next in ${formatShortWait(rateLimit.retryAfterMs)}`
                : `${rateLimit.remaining} of ${rateLimit.max} left`}
            </span>
          ) : null}
        </header>

        <section className="guestCard guestNowCard" aria-label="Currently listening">
          {nowPlaying ? (
            <div className="guestNowRow">
              {nowPlaying.image
                ? <img className="guestNowArt" src={nowPlaying.image} alt="" />
                : <div className="guestNowArt guestArtFallback"><Disc3 size={22} /></div>
              }
              <div className="guestNowMeta">
                <span className="guestNowLabel">
                  {nowPlaying.isPlaying ? "Now on speakers" : "Stopped on speakers"}
                </span>
                <strong>{nowPlaying.name}</strong>
                <small>{nowPlaying.artists}</small>
                {nowPlaying.requestedBy ? (
                  <span className="guestRequesterBadge">
                    Requested by {nowPlaying.requestedBy}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="guestNowEmpty">
              <Disc3 size={20} />
              <span>
                {statusLoading
                  ? "Loading speaker status…"
                  : "Nothing playing right now — start music on the jukebox first."}
              </span>
            </div>
          )}
        </section>

        <section className="guestSection">
          <div className="guestFieldGroup">
            <label className="guestFieldLabel" htmlFor="guest-name-input">
              Your name (optional)
            </label>
            <input
              id="guest-name-input"
              className="guestInput"
              type="text"
              maxLength={24}
              autoComplete="nickname"
              placeholder="Your name (optional)"
              value={guestName}
              onChange={handleNameChange}
            />
          </div>

          <form className="guestSearchForm" onSubmit={handleSearchSubmit}>
            <div className="guestSearchField">
              <Search size={18} aria-hidden />
              <input
                className="guestInput guestSearchInput"
                type="search"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Search Spotify tracks"
                placeholder="Search Spotify tracks…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className="guestClearBtn"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setResults([]);
                    setHasSearched(false);
                  }}
                >
                  <X size={16} />
                </button>
              ) : null}
            </div>
            <button
              type="submit"
              className="guestSearchBtn"
              disabled={!query.trim() || searching}
            >
              {searching ? <Loader2 size={16} className="guestSpin" /> : "Find"}
            </button>
          </form>

          {notice ? (
            <Toast
              message={notice.message}
              tone={notice.tone}
              inline
              onDismiss={clearNotice}
            />
          ) : null}

          {results.length ? (
            <div className="guestTrackList" aria-label="Search results">
              {results.map((track) => {
                const isQueued = queuedUris.has(track.uri);
                const isBusy = queueingUri === track.uri;
                const disabled = isBusy || isQueued || quotaExhausted;
                return (
                  <TrackRow
                    key={track.uri || track.id}
                    variant="card"
                    showArt
                    artUrl={track.image || ""}
                    artSize="lg"
                    title={track.name}
                    subtitle={`${track.artists}${track.durationMs ? ` · ${formatMs(track.durationMs)}` : ""}`}
                    trailing={
                      <button
                        type="button"
                        className={`uiTrackQueueBtn uiTrackQueueBtn--labeled ${isQueued ? "is-queued" : ""}`}
                        disabled={disabled}
                        onClick={() => handleQueueTrack(track)}
                      >
                        {isBusy ? (
                          <Loader2 size={15} className="guestSpin" />
                        ) : isQueued ? (
                          <>
                            <Check size={15} />
                            <span>Queued</span>
                          </>
                        ) : (
                          <>
                            <Plus size={15} />
                            <span>Queue</span>
                          </>
                        )}
                      </button>
                    }
                  />
                );
              })}
            </div>
          ) : hasSearched && !searching ? (
            <p className="guestEmptyCopy">No tracks matched “{query.trim()}”.</p>
          ) : null}
        </section>

        <section className="guestSection">
          <div className="guestSectionHeader">
            <h2>Up Next</h2>
            {queue.length ? <span>{queue.length}</span> : null}
          </div>
          {queue.length ? (
            <div className="guestCard guestQueueList">
              {queue.map((track, index) => (
                <TrackRow
                  key={`${track.id || track.uri}-${index}`}
                  index={index + 1}
                  showArt
                  artUrl={track.image || ""}
                  artSize="md"
                  title={track.name}
                  subtitle={track.artists}
                  requester={track.requestedBy || ""}
                />
              ))}
            </div>
          ) : (
            <p className="guestEmptyCopy">Nothing queued up yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function loadOrCreateGuestId() {
  const existing = readStorage(GUEST_ID_STORAGE_KEY);
  if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const next =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  writeStorage(GUEST_ID_STORAGE_KEY, next);
  return next;
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch (_error) {
    return "";
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (_error) {
  }
}
