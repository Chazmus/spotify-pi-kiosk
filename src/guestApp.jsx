import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Disc3, Loader2, Plus, Search, X } from "lucide-react";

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
  const [notice, setNotice] = useState(null);
  const searchSeqRef = useRef(0);
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((text, tone = "info") => {
    if (!text) return;
    clearTimeout(noticeTimerRef.current);
    setNotice({ text, tone });
    noticeTimerRef.current = setTimeout(() => setNotice(null), tone === "error" ? 6000 : 4000);
  }, []);

  useEffect(() => () => clearTimeout(noticeTimerRef.current), []);

  const guestHeaders = useCallback(() => ({
    "X-Guest-Id": guestId
  }), [guestId]);

  const refreshStatus = useCallback(async () => {
    try {
      const data = await guestApi("/api/guest/status", {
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
      const data = await guestApi(`/api/guest/search?q=${encodeURIComponent(trimmed)}`);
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
      const data = await guestApi("/api/guest/queue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...guestHeaders()
        },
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
      showNotice(`Queued ${track.name}`, "info");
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
            <div
              className={`guestNotice ${notice.tone === "error" ? "is-error" : ""}`}
              role="status"
            >
              <span>{notice.text}</span>
              <button
                type="button"
                className="guestNoticeClose"
                aria-label="Dismiss"
                onClick={() => setNotice(null)}
              >
                <X size={14} />
              </button>
            </div>
          ) : null}

          {results.length ? (
            <div className="guestTrackList" aria-label="Search results">
              {results.map((track) => {
                const isQueued = queuedUris.has(track.uri);
                const isBusy = queueingUri === track.uri;
                const disabled = isBusy || isQueued || quotaExhausted;
                return (
                  <div key={track.uri || track.id} className="guestTrackRow">
                    {track.image
                      ? <img className="guestTrackArt" src={track.image} alt="" />
                      : <div className="guestTrackArt guestArtFallback" />
                    }
                    <div className="guestTrackMeta">
                      <strong>{track.name}</strong>
                      <small>
                        {track.artists}
                        {track.durationMs ? ` · ${formatDuration(track.durationMs)}` : ""}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={`guestQueueBtn ${isQueued ? "is-queued" : ""}`}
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
                  </div>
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
                <div key={`${track.id || track.uri}-${index}`} className="guestQueueRow">
                  <span className="guestQueueIndex">{index + 1}</span>
                  {track.image
                    ? <img className="guestQueueArt" src={track.image} alt="" />
                    : <div className="guestQueueArt guestArtFallback" />
                  }
                  <div className="guestTrackMeta">
                    <strong>{track.name}</strong>
                    <small>{track.artists}</small>
                    {track.requestedBy ? (
                      <span className="guestQueueRequester">
                        Requested by {track.requestedBy}
                      </span>
                    ) : null}
                  </div>
                </div>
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

async function guestApi(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch (_error) {
      json = null;
    }
  }
  if (!response.ok) {
    const error = new Error(json?.error || response.statusText || "Request failed");
    error.status = response.status;
    error.payload = json;
    throw error;
  }
  return json;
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

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const min = Math.floor(total / 60);
  const sec = String(total % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

function formatShortWait(ms) {
  const seconds = Math.max(1, Math.ceil(Number(ms || 0) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes}m`;
}
