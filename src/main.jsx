import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  Home,
  Library,
  ListMusic,
  ListOrdered,
  ListPlus,
  Loader2,
  LogIn,
  Minus,
  Pause,
  Play,
  Plus,
  QrCode,
  Radio,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  Speaker
} from "lucide-react";
import "./styles/tokens.css";
import "./styles/base.css";
import { BlendImage } from "./components/BlendImage.jsx";
import { EmptyState } from "./components/EmptyState.jsx";
import { IconButton } from "./components/IconButton.jsx";
import { Overlay } from "./components/Overlay.jsx";
import { Toast } from "./components/Toast.jsx";
import { TrackRow } from "./components/TrackRow.jsx";
import "./styles.css";
import {
  applyVirtualKey,
  usePrefersVirtualKeyboard,
  VirtualKeyboard
} from "./virtualKeyboard.jsx";
import { readDemoMode } from "./lib/demoMode.js";
import { api } from "./lib/api.js";
import { demoCommand, demoConfig, demoDetail, demoHome, demoQueue } from "./lib/demoData.js";
import { artists, contextName, formatMs, largestImage, readableType } from "./lib/format.js";
import {
  applyPlayerOptimistic,
  nextRepeat,
  normalizeQueueEntries,
  shouldOpenNowPlaying,
  shouldShowUpNext
} from "./lib/playerState.js";
import { usePageTransition } from "./hooks/usePageTransition.js";
import { usePlayer } from "./hooks/usePlayer.js";
import { useProgress } from "./hooks/useProgress.js";
import { useScrollGestures } from "./hooks/useScrollGestures.js";
import { useToast } from "./hooks/useToast.js";
import { useWakeLock } from "./hooks/useWakeLock.js";
import { GuestApp } from "./guestApp.jsx";

export function isGuestPath(pathname = window.location.pathname) {
  return pathname === "/guest" || pathname.startsWith("/guest/");
}

const BROWSE_TIMEOUT_MS = 30000;
const NOW_FOCUS_TIMEOUT_MS = 15000;
const DEVICE_HINT_INITIAL_MS = 10000;
const DEVICE_HINT_VISIBLE_MS = 14000;
const DIM_TIMEOUT_MS = 120000;
const BLACK_TIMEOUT_MS = 600000;
const INTERACT_MOVE_THROTTLE_MS = 400;
const HOME_STALE_MS = 120000;

export function App() {
  const demoMode = useMemo(
    () => readDemoMode(window.location.search),
    []
  );
  const isDemo = demoMode !== null;
  const [config, setConfig] = useState(null);
  const [view, setView] = useState("library");
  const [query, setQuery] = useState("");
  const [home, setHome] = useState(null);
  const [allPlaylists, setAllPlaylists] = useState(null);
  const [searchResults, setSearchResults] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailStack, setDetailStack] = useState([]);
  const [detailReturnView, setDetailReturnView] = useState("library");
  const [searchOpen, setSearchOpen] = useState(false);
  const [guestQrOpen, setGuestQrOpen] = useState(false);
  const [queueRefreshTick, setQueueRefreshTick] = useState(0);
  const [radioLoading, setRadioLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastInteraction, setLastInteraction] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const { toast: errorToast, showToast: showErrorToast, clearToast: clearError } = useToast({
    errorDurationMs: 8000,
    dedupeWindowMs: 8000
  });
  const { toast: noticeToast, showToast: showNoticeToast, clearToast: clearGuestNotice } = useToast({
    durationMs: 4500
  });
  const showError = useCallback((message) => showErrorToast(message, "error"), [showErrorToast]);
  const showGuestNotice = useCallback((message) => showNoticeToast(message, "notice"), [showNoticeToast]);
  const radioQueueTimerRef = useRef(null);
  const lastHomeLoadRef = useRef(0);
  const wasPlayingRef = useRef(false);
  const lastInteractMove = useRef(0);

  const handleQueueRefresh = useCallback(() => {
    setQueueRefreshTick((tick) => tick + 1);
  }, []);

  const handleShowNow = useCallback(() => {
    setView("now");
    setLastInteraction(Date.now());
  }, []);

  const { player, setPlayer, schedulePlayerRefresh } = usePlayer({
    isDemo,
    demoMode,
    onConfig: setConfig,
    onError: showError,
    onClearError: clearError,
    onGuestNotice: showGuestNotice,
    onQueueRefresh: handleQueueRefresh,
    onShowNow: handleShowNow
  });

  const item = player?.item || null;
  const albumImage = largestImage(item?.album?.images || item?.images || []);
  const artistImage = largestImage(item?.artists?.[0]?.images || []);
  const backdropImage = artistImage || albumImage;

  const isPlaying = Boolean(player?.is_playing);
  const hasPlayback = Boolean(item);
  const progress = useProgress(player, now);
  const idleFor = Date.now() - lastInteraction;
  const inactiveAudio = !isPlaying;
  const blackedOut = inactiveAudio && idleFor > BLACK_TIMEOUT_MS;
  const dimmed = inactiveAudio && idleFor > DIM_TIMEOUT_MS;

  useWakeLock(isPlaying && !blackedOut);
  useScrollGestures();

  const loadHome = useCallback(async ({ force = false } = {}) => {
    if (!config?.authenticated || isDemo) return;
    if (home && !force && Date.now() - lastHomeLoadRef.current < HOME_STALE_MS) return;
    if (!home) setLoading(true);
    try {
      const nextHome = await api("/api/browse/home");
      setHome(nextHome);
      lastHomeLoadRef.current = Date.now();
      clearError();
    } catch (apiError) {
      if (!home) showError(apiError.message);
    } finally {
      if (!home) setLoading(false);
    }
  }, [clearError, config?.authenticated, home, isDemo, showError]);

  useEffect(() => {
    if (!isDemo) return;
    setConfig(demoConfig());
    setHome(demoHome());
    setView(demoMode === "now" ? "now" : "library");
  }, [demoMode, isDemo]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (view === "library") loadHome();
  }, [loadHome, view]);

  useEffect(() => {
    if (isDemo) return undefined;
    if (hasPlayback || isPlaying) return undefined;
    const timeout = setTimeout(() => {
      setView((current) => (current === "now" ? "library" : current));
    }, 2000);
    return () => clearTimeout(timeout);
  }, [hasPlayback, isDemo, isPlaying]);

  useEffect(() => {
    if (view === "now" || !isPlaying) return;
    const timeout = setTimeout(() => setView("now"), BROWSE_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [view, isPlaying, lastInteraction]);

  useEffect(() => {
    if (wasPlayingRef.current && !isPlaying && view === "now") {
      setLastInteraction(Date.now());
    }
    wasPlayingRef.current = isPlaying;
  }, [isPlaying, view]);

  const interact = useCallback(() => setLastInteraction(Date.now()), []);

  const openGuestQr = useCallback(() => {
    interact();
    setSearchOpen(false);
    setGuestQrOpen(true);
  }, [interact]);

  const closeGuestQr = useCallback(() => {
    interact();
    setGuestQrOpen(false);
  }, [interact]);

  const interactOnMove = useCallback(() => {
    const t = Date.now();
    if (t - lastInteractMove.current < INTERACT_MOVE_THROTTLE_MS) return;
    lastInteractMove.current = t;
    setLastInteraction(t);
  }, []);

  const goHome = useCallback(() => {
    interact();
    setView("library");
    setSearchOpen(false);
    setDetail(null);
    setDetailStack([]);
    setDetailReturnView("library");
    setSearchResults(null);
    setQuery("");
    loadHome();
  }, [interact, loadHome]);

  const backFromDetail = useCallback(() => {
    interact();
    if (detailStack.length) {
      const stack = [...detailStack];
      const previous = stack.pop();
      setDetailStack(stack);
      setDetail(previous);
      return;
    }
    const target = detailReturnView || "library";
    setView(target);
    setDetail(null);
    if (target === "library") loadHome();
  }, [detailReturnView, detailStack, interact, loadHome]);

  const openAllPlaylists = useCallback(async () => {
    interact();
    setSearchOpen(false);
    setDetail(null);
    setDetailStack([]);
    setView("playlists");
    if (isDemo) {
      setAllPlaylists(demoHome().playlists.items);
      return;
    }
    if (!config?.authenticated) return;
    if (!allPlaylists) setLoading(true);
    try {
      const data = await api("/api/browse/playlists");
      setAllPlaylists(data?.items || []);
      clearError();
    } catch (apiError) {
      showError(apiError.message);
    } finally {
      if (!allPlaylists) setLoading(false);
    }
  }, [allPlaylists, clearError, config?.authenticated, interact, isDemo, showError]);

  const openNowPlaying = () => {
    interact();
    setSearchOpen(false);
    if (hasPlayback) setView("now");
  };

  const openSearch = () => {
    interact();
    setView("library");
    setSearchOpen(true);
    loadHome();
  };

  const runSearch = async (event) => {
    event?.preventDefault();
    interact();
    const nextQuery = query.trim();
    if (!nextQuery) {
      setSearchResults(null);
      setView("library");
      setSearchOpen(false);
      return;
    }
    setLoading(true);
    setDetail(null);
    try {
      setSearchResults(await api(`/api/search?q=${encodeURIComponent(nextQuery)}`));
      setView("library");
      setSearchOpen(false);
      clearError();
    } catch (apiError) {
      showError(apiError.message);
    } finally {
      setLoading(false);
    }
  };

  const openDetail = useCallback(async (kind, id, options = {}) => {
    interact();
    setLoading(true);
    try {
      const data = isDemo ? demoDetail(kind, id) : await api(`/api/${kind}/${id}`);
      if (options.push && detail) {
        setDetailStack((stack) => [...stack, detail]);
      } else if (!options.push) {
        setDetailStack([]);
        setDetailReturnView(options.returnView || "library");
      }
      setDetail({ kind, data });
      setView("detail");
      clearError();
    } catch (apiError) {
      showError(apiError.message);
    } finally {
      setLoading(false);
    }
  }, [clearError, detail, interact, isDemo, showError]);

  const command = async (url, body, method = "POST") => {
    interact();
    if (isDemo) {
      setPlayer((current) =>
        applyPlayerOptimistic(demoCommand(current, url, body), url, body)
      );
      if (shouldOpenNowPlaying(url)) setView("now");
      return;
    }

    const snapshot = player;
    setPlayer((current) => applyPlayerOptimistic(current, url, body));
    if (shouldOpenNowPlaying(url)) {
      lastHomeLoadRef.current = 0;
      setView("now");
    }

    try {
      await api(url, {
        method,
        body: body ? JSON.stringify(body) : undefined
      });
      schedulePlayerRefresh([400, 1200]);
      clearError();
    } catch (apiError) {
      setPlayer(snapshot);
      showError(apiError.message);
      schedulePlayerRefresh([600]);
    }
  };

  const playTrack = useCallback(async (track) => {
    if (!track?.uri) return;
    interact();
    if (isDemo) {
      setPlayer((current) =>
        applyPlayerOptimistic(demoCommand(current, "/api/player/play", { uri: track.uri }), "/api/player/play", { uri: track.uri })
      );
      setView("now");
      return;
    }
    const snapshot = player;
    setPlayer((current) =>
      current ? { ...current, item: track, is_playing: true } : current
    );
    lastHomeLoadRef.current = 0;
    setView("now");
    try {
      await api("/api/player/play", {
        method: "PUT",
        body: JSON.stringify({ uri: track.uri })
      });
      schedulePlayerRefresh([400, 1200]);
      clearError();
    } catch (apiError) {
      setPlayer(snapshot);
      showError(apiError.message);
      schedulePlayerRefresh([600]);
    }
  }, [clearError, interact, isDemo, player, schedulePlayerRefresh, showError]);

  useEffect(() => () => clearTimeout(radioQueueTimerRef.current), []);

  const startSongRadio = useCallback(async () => {
    if (!item?.uri?.startsWith("spotify:track:") || radioLoading) return;
    interact();
    if (isDemo) {
      setPlayer((current) =>
        current
          ? {
              ...current,
              context_label: { type: "song radio", name: item.name }
            }
          : current
      );
      showGuestNotice(`Song Radio · ${item.name}`);
      return;
    }
    setRadioLoading(true);
    try {
      await api("/api/player/radio", {
        method: "POST",
        body: JSON.stringify({ uri: item.uri, name: item.name })
      });
      clearError();
      setPlayer((current) =>
        current
          ? {
              ...current,
              context_label: { type: "song radio", name: item.name }
            }
          : current
      );
      showGuestNotice(`Song Radio · ${item.name}`);
      schedulePlayerRefresh([600, 1800, 3500]);
      setQueueRefreshTick((tick) => tick + 1);
      clearTimeout(radioQueueTimerRef.current);
      radioQueueTimerRef.current = setTimeout(() => {
        setQueueRefreshTick((tick) => tick + 1);
      }, 1800);
    } catch (apiError) {
      showError(apiError.message);
    } finally {
      setRadioLoading(false);
    }
  }, [clearError, interact, isDemo, item?.name, item?.uri, radioLoading, schedulePlayerRefresh, showError, showGuestNotice]);

  const queueTrack = useCallback(async (track) => {
    if (!track?.uri) return false;
    interact();
    if (isDemo) {
      showGuestNotice(`Queued ${track.name}`);
      return true;
    }
    try {
      await api("/api/player/queue", {
        method: "POST",
        body: JSON.stringify({ uri: track.uri })
      });
      clearError();
      setQueueRefreshTick((tick) => tick + 1);
      showGuestNotice(`Queued ${track.name}`);
      return true;
    } catch (apiError) {
      showError(apiError.message);
      return false;
    }
  }, [clearError, interact, isDemo, showError, showGuestNotice]);

  const toggleSaved = async () => {
    const trackId = item?.id;
    if (!trackId || item?.type === "episode") return;
    interact();
    if (isDemo) {
      setPlayer((current) =>
        current?.item
          ? { ...current, item: { ...current.item, saved: !current.item.saved } }
          : current
      );
      return;
    }

    const snapshot = player;
    const nextSaved = !item?.saved;
    setPlayer((current) =>
      current?.item
        ? { ...current, item: { ...current.item, saved: nextSaved } }
        : current
    );

    try {
      await api(`/api/tracks/${trackId}/saved`, {
        method: nextSaved ? "PUT" : "DELETE"
      });
      clearError();
    } catch (apiError) {
      setPlayer(snapshot);
      showError(apiError.message);
    }
  };

  const sections = useMemo(
    () => buildSections(home, searchResults, { onOpenAllPlaylists: openAllPlaylists }),
    [home, openAllPlaylists, searchResults]
  );
  const showSideControls = view !== "now" || !hasPlayback;
  const nowFocusMode =
    view === "now" &&
    hasPlayback &&
    isPlaying &&
    !guestQrOpen &&
    idleFor > NOW_FOCUS_TIMEOUT_MS;
  const deviceName = config?.deviceName || player?.device?.name || "Spotify";
  const guestEnabled = Boolean(config?.guest?.enabled);
  const pageTransition = usePageTransition(view);

  if (blackedOut) {
    return <button className="blackout" aria-label="Wake display" onClick={interact} />;
  }

  return (
    <main
      className={`app ${dimmed ? "is-dimmed" : ""} ${nowFocusMode ? "is-now-focused" : ""} ${showSideControls ? "browseShell" : "nowShell"}`}
      onPointerDown={interact}
      onPointerMove={interactOnMove}
    >
      {backdropImage ? (
        <BlendImage
          className="backdrop"
          imageKey={`${item?.id || "track"}-${backdropImage.url}`}
          src={backdropImage.url}
        />
      ) : null}
      <div className="shade" />

      {showSideControls ? (
        <SideControls
          key="side-rail"
          hasPlayback={hasPlayback}
          searchActive={Boolean(searchResults)}
          searchOpen={searchOpen}
          guestEnabled={guestEnabled}
          guestQrOpen={guestQrOpen}
          onHome={goHome}
          onSearch={openSearch}
          onOpenGuestQr={openGuestQr}
          onNow={openNowPlaying}
        />
      ) : null}

      {searchOpen ? (
        <SearchOverlay
          query={query}
          setQuery={setQuery}
          onSubmit={runSearch}
          onClose={() => setSearchOpen(false)}
          virtualKeyboardEnabled={config?.virtualKeyboardEnabled !== false}
        />
      ) : null}

      {guestQrOpen && guestEnabled ? (
        <GuestQrOverlay
          url={config?.guest?.url || ""}
          deviceName={deviceName}
          onClose={closeGuestQr}
        />
      ) : null}

      {!config?.configured ? (
        <EmptyState
          variant="panel"
          title="Spotify setup needed"
          description={
            <>
              Fill in <code>{config?.envFile || ".env"}</code> with your Spotify client ID and secret, then restart the server.
            </>
          }
        />
      ) : null}
      {config?.configured && !config?.authenticated ? (
        <EmptyState
          variant="panel"
          title="Connect Spotify"
          description="Authorize the Spotify Premium account for this stereo."
          action={
            <a className="loginLink" href="/api/auth/login">
              <LogIn size={15} /> Login with Spotify
            </a>
          }
        />
      ) : null}
      {errorToast ? (
        <Toast message={errorToast.message} tone="error" onDismiss={clearError} />
      ) : noticeToast ? (
        <Toast message={noticeToast.message} tone="notice" onDismiss={clearGuestNotice} />
      ) : null}
      {loading ? <Loader2 className="spinner" size={20} /> : null}

      <div className="pageStack">
        {view === "now" && hasPlayback ? (
          <PageLayer transition={pageTransition}>
            <NowPlaying
              item={item}
              image={albumImage}
              player={player}
              progress={progress}
              isDemo={isDemo}
              isPlaying={isPlaying}
              focused={nowFocusMode}
              deviceName={deviceName}
              deviceHintEnabled={config?.deviceHint?.enabled !== false}
              deviceHintIntervalMs={config?.deviceHint?.intervalMs ?? 300000}
              guestEnabled={guestEnabled}
              guestQrOpen={guestQrOpen}
              queueRefreshTick={queueRefreshTick}
              radioEnabled={Boolean(config?.radio?.enabled)}
              radioLoading={radioLoading}
              onOpenGuestQr={openGuestQr}
              onStartRadio={startSongRadio}
              onCommand={command}
              onPlayTrack={playTrack}
              onToggleSaved={toggleSaved}
              onLibrary={goHome}
            />
          </PageLayer>
        ) : null}

        {view === "library" ? (
          <PageLayer transition={pageTransition}>
            <LibraryView
              sections={sections}
              searchActive={Boolean(searchResults)}
              authenticated={Boolean(config?.authenticated)}
              onPlay={command}
              onDetail={openDetail}
            />
          </PageLayer>
        ) : null}

        {view === "playlists" ? (
          <PageLayer transition={pageTransition}>
            <AllPlaylistsView
              items={allPlaylists || home?.playlists?.items || []}
              loading={loading && !allPlaylists}
              onBack={goHome}
              onPlay={command}
              onDetail={(kind, id) => openDetail(kind, id, { returnView: "playlists" })}
            />
          </PageLayer>
        ) : null}

        {view === "detail" ? (
          <PageLayer transition={pageTransition}>
            <Detail
              detail={detail}
              onPlay={command}
              onQueueTrack={queueTrack}
              onBack={backFromDetail}
              onDetail={(kind, id) => openDetail(kind, id, { push: true })}
            />
          </PageLayer>
        ) : null}
      </div>
    </main>
  );
}

function GuestQrOverlay({ url, deviceName, onClose }) {
  return (
    <Overlay
      open
      layer="modal"
      align="center"
      label="Add to Queue"
      backdropLabel="Close Guest Queue"
      className="guestQrOverlay"
      onClose={onClose}
    >
      <div className="guestQrCard">
        <IconButton
          variant="glass"
          size="sm"
          round
          className="guestQrClose"
          aria-label="Close"
          title="Close"
          onClick={onClose}
        >
          <X size={18} />
        </IconButton>
        <p className="guestQrEyebrow">Guest Queue</p>
        <h2>Add to Queue</h2>
        <p className="guestQrCopy">
          Scan on home Wi-Fi to add songs to {deviceName}
        </p>
        <div className="guestQrFrame">
          <img src="/api/guest/qr.svg" alt="QR code to open Guest Queue" />
        </div>
        {url ? <code className="guestQrUrl">{url}</code> : null}
      </div>
    </Overlay>
  );
}

function PageLayer({ transition, children }) {
  return <div className={`pageLayer pageLayer--${transition}`}>{children}</div>;
}

function SideControls({
  hasPlayback,
  searchActive,
  searchOpen,
  guestEnabled,
  guestQrOpen,
  onHome,
  onSearch,
  onOpenGuestQr,
  onNow
}) {
  return (
    <nav className="sideRail" aria-label="Library controls">
      <IconButton
        variant="rail"
        size="rail"
        active={searchActive}
        className="railPrimary"
        onClick={onHome}
        title={searchActive ? "Home" : "Library"}
        aria-label={searchActive ? "Home" : "Library"}
      >
        {searchActive ? <Home size={20} /> : <ListMusic size={20} />}
      </IconButton>
      <IconButton
        variant="rail"
        size="rail"
        active={searchOpen}
        onClick={onSearch}
        title="Search"
        aria-label="Search"
      >
        <Search size={18} />
      </IconButton>
      {guestEnabled ? (
        <IconButton
          variant="rail"
          size="rail"
          active={guestQrOpen}
          onClick={onOpenGuestQr}
          title="Guest Queue"
          aria-label="Guest Queue"
        >
          <QrCode size={18} />
        </IconButton>
      ) : null}
      {hasPlayback ? (
        <IconButton
          variant="rail"
          size="rail"
          className="nowRailButton"
          onClick={onNow}
          title="Now Playing"
          aria-label="Now Playing"
        >
          <Disc3 size={18} />
        </IconButton>
      ) : null}
    </nav>
  );
}

function SearchOverlay({ query, setQuery, onSubmit, onClose, virtualKeyboardEnabled = true }) {
  const inputRef = useRef(null);
  const blockOsKeyboard = usePrefersVirtualKeyboard();
  const showVirtualKeyboard = virtualKeyboardEnabled && blockOsKeyboard;
  const scrollSnapshotRef = useRef(null);

  useLayoutEffect(() => {
    const libraryScroll = document.querySelector(".libraryScroll");
    scrollSnapshotRef.current = {
      windowX: window.scrollX,
      windowY: window.scrollY,
      libraryScrollTop: libraryScroll?.scrollTop ?? 0
    };
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    return () => {
      const snapshot = scrollSnapshotRef.current;
      if (!snapshot) return;
      window.scrollTo(snapshot.windowX, snapshot.windowY);
      if (libraryScroll) libraryScroll.scrollTop = snapshot.libraryScrollTop;
    };
  }, []);

  useEffect(() => {
    if (showVirtualKeyboard) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [showVirtualKeyboard]);

  const handleVirtualKey = useCallback(
    (key, options) => {
      setQuery((current) => applyVirtualKey(current, key, options));
    },
    [setQuery]
  );

  const submitFromKeyboard = useCallback(() => {
    onSubmit();
  }, [onSubmit]);

  return (
    <Overlay
      open
      as="form"
      layer="overlay"
      align={showVirtualKeyboard ? "bottom" : "top"}
      label="Search Spotify"
      backdropLabel="Close search"
      className={`searchOverlay ${showVirtualKeyboard ? "" : "is-native-keyboard"}`}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="searchSheet">
        <div className="searchSheetHeader">
          <div className="searchField">
            <Search size={18} strokeWidth={1.5} aria-hidden />
            <input
              ref={inputRef}
              value={query}
              readOnly={showVirtualKeyboard}
              inputMode="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Search Spotify"
              onChange={(event) => {
                if (!showVirtualKeyboard) setQuery(event.target.value);
              }}
              onFocus={(event) => {
                if (showVirtualKeyboard) event.target.blur();
              }}
              placeholder="Search Spotify"
            />
          </div>
          {!showVirtualKeyboard ? (
            <button
              type="submit"
              className="searchSubmit"
              disabled={!query.trim()}
            >
              Search
            </button>
          ) : null}
          <IconButton
            variant="glyph"
            className="searchClose"
            onClick={onClose}
            title="Close"
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.5} />
          </IconButton>
        </div>
        {showVirtualKeyboard ? (
          <VirtualKeyboard onKey={handleVirtualKey} onSearch={submitFromKeyboard} />
        ) : null}
      </div>
    </Overlay>
  );
}

function QueueOverlay({ open, items, onClose, onPlayTrack }) {
  return (
    <Overlay
      open={open}
      keepMounted
      layer="overlay"
      align="drawer"
      label="Up next"
      backdropLabel="Close queue"
      className="queueOverlay"
      onClose={onClose}
    >
      <aside className="queueDrawer" aria-label="Up next">
        <div className="queueDrawerHeader">
          <div>
            <p className="queueDrawerEyebrow">Queue</p>
            <h2>Up next</h2>
          </div>
          <IconButton
            variant="glass"
            size="sm"
            round
            onClick={onClose}
            title="Close"
            aria-label="Close"
          >
            <X size={18} />
          </IconButton>
        </div>
        <div className="queueDrawerList">
          {!items.length ? (
            <p className="queueDrawerEmpty">Nothing queued</p>
          ) : null}
          {items.map((track, index) => {
            const art = largestImage(track.album?.images || track.images || []);
            return (
              <TrackRow
                key={`${track.id || track.uri}-${index}`}
                index={index + 1}
                artUrl={art?.url || ""}
                showArt
                artSize="md"
                title={track.name}
                subtitle={artists(track)}
                requester={track.requestedBy || ""}
                onSelect={() => onPlayTrack(track)}
                selectTitle={`Play ${track.name}`}
              />
            );
          })}
        </div>
      </aside>
    </Overlay>
  );
}

function NowPlaying({
  item,
  image,
  player,
  progress,
  isDemo,
  isPlaying,
  focused,
  deviceName,
  deviceHintEnabled,
  deviceHintIntervalMs,
  guestEnabled,
  guestQrOpen,
  queueRefreshTick,
  radioEnabled,
  radioLoading,
  onOpenGuestQr,
  onStartRadio,
  onCommand,
  onPlayTrack,
  onToggleSaved,
  onLibrary
}) {
  const duration = item?.duration_ms || 0;
  const repeat = player?.repeat_state || "off";
  const saved = Boolean(item?.saved);
  const canSave = item?.type !== "episode" && Boolean(item?.id);
  const canRadio = radioEnabled && Boolean(item?.uri?.startsWith("spotify:track:"));
  const contextLabel = contextName(player, item);
  const remoteVolume = player?.device?.volume_percent ?? 50;
  const [volumeValue, setVolumeValue] = useState(remoteVolume);
  const [volumeVisible, setVolumeVisible] = useState(true);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueItems, setQueueItems] = useState([]);
  const volumeTimer = useRef(null);
  const lastCommittedVolume = useRef(remoteVolume);
  const isDraggingVolumeRef = useRef(false);
  const latestVolumeRef = useRef(remoteVolume);
  const focusActive = Boolean(focused && !queueOpen && !guestQrOpen);
  const [deviceHintVisible, setDeviceHintVisible] = useState(false);
  const nextTrack = queueItems[0] || null;
  const upNextVisible = shouldShowUpNext({
    focusActive,
    isPlaying,
    repeat,
    deviceHintVisible,
    nextTrack,
    duration,
    progress
  });

  useEffect(() => {
    if (!focusActive || !deviceHintEnabled) {
      setDeviceHintVisible(false);
      return undefined;
    }
    let hideTimer;
    const showHint = () => {
      setDeviceHintVisible(true);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setDeviceHintVisible(false), DEVICE_HINT_VISIBLE_MS);
    };
    const initial = setTimeout(showHint, DEVICE_HINT_INITIAL_MS);
    const interval = setInterval(showHint, deviceHintIntervalMs);
    return () => {
      clearTimeout(initial);
      clearTimeout(hideTimer);
      clearInterval(interval);
    };
  }, [deviceHintEnabled, deviceHintIntervalMs, focusActive]);

  useEffect(() => {
    if (isDraggingVolumeRef.current) return;
    setVolumeValue(remoteVolume);
    latestVolumeRef.current = remoteVolume;
    lastCommittedVolume.current = remoteVolume;
  }, [remoteVolume]);

  const showVolume = useCallback(() => {
    setVolumeVisible(true);
    if (volumeTimer.current) clearTimeout(volumeTimer.current);
    volumeTimer.current = setTimeout(() => setVolumeVisible(false), 3500);
  }, []);

  useEffect(() => {
    showVolume();
    return () => {
      if (volumeTimer.current) clearTimeout(volumeTimer.current);
    };
  }, [showVolume]);

  const refreshQueue = useCallback(async () => {
    if (isDemo) {
      setQueueItems(demoQueue(item?.id));
      return;
    }
    try {
      const data = await api("/api/player/queue");
      setQueueItems(normalizeQueueEntries(data, item?.id));
    } catch (_error) {
      setQueueItems([]);
    }
  }, [isDemo, item?.id]);

  useEffect(() => {
    refreshQueue();
    const interval = setInterval(refreshQueue, isPlaying ? 5000 : 12000);
    return () => clearInterval(interval);
  }, [refreshQueue, isPlaying, item?.id]);

  useEffect(() => {
    if (queueOpen) refreshQueue();
  }, [queueOpen, refreshQueue]);

  useEffect(() => {
    if (queueRefreshTick > 0) refreshQueue();
  }, [queueRefreshTick, refreshQueue]);

  const playQueueTrack = useCallback((track) => {
    if (!track?.uri) return;
    setQueueOpen(false);
    onPlayTrack(track);
  }, [onPlayTrack]);

  const commitVolume = useCallback((value = latestVolumeRef.current) => {
    const percent = Math.max(0, Math.min(100, Math.round(Number(value))));
    isDraggingVolumeRef.current = false;
    latestVolumeRef.current = percent;
    setVolumeValue(percent);
    if (percent === lastCommittedVolume.current) {
      showVolume();
      return;
    }
    lastCommittedVolume.current = percent;
    onCommand("/api/player/volume", { percent });
    showVolume();
  }, [onCommand, showVolume]);

  const stepVolume = useCallback((delta) => {
    commitVolume(latestVolumeRef.current + delta);
  }, [commitVolume]);

  return (
    <section
      className={`nowPlaying ${focusActive ? "is-focused" : ""}`}
      onPointerMove={showVolume}
      onPointerDown={showVolume}
    >
      <div className={`volumeStrip ${volumeVisible ? "is-visible" : ""}`}>
        <div className="volumeIcon">
          <Volume2 size={14} />
        </div>
        <button
          type="button"
          className="volumeStepBtn"
          aria-label="Volume up"
          onClick={() => stepVolume(5)}
        >
          <Plus size={16} strokeWidth={2} />
        </button>
        <div className="volumeSliderWrap">
          <input
            aria-label="Volume"
            type="range"
            min="0"
            max="100"
            value={volumeValue}
            style={{ "--volume-percent": `${volumeValue}%` }}
            onPointerDown={() => {
              isDraggingVolumeRef.current = true;
              showVolume();
            }}
            onTouchStart={() => {
              isDraggingVolumeRef.current = true;
              showVolume();
            }}
            onChange={(event) => {
              const next = Number(event.currentTarget.value);
              latestVolumeRef.current = next;
              setVolumeValue(next);
              showVolume();
            }}
            onPointerUp={(event) => commitVolume(event.currentTarget.value)}
            onPointerCancel={(event) => commitVolume(event.currentTarget.value)}
            onTouchEnd={(event) => commitVolume(event.currentTarget.value)}
            onKeyUp={(event) => commitVolume(event.currentTarget.value)}
            onBlur={(event) => commitVolume(event.currentTarget.value)}
          />
        </div>
        <button
          type="button"
          className="volumeStepBtn"
          aria-label="Volume down"
          onClick={() => stepVolume(-5)}
        >
          <Minus size={16} strokeWidth={2} />
        </button>
        <span className="volumeValue">{volumeValue}%</span>
      </div>

      <div className="nowHeader">
        <IconButton
          variant="glass"
          size="sm"
          onClick={onLibrary}
          title="Library"
          aria-label="Library"
        >
          <ListMusic size={18} />
        </IconButton>
        <div className="nowContext">
          <p>Playing from {contextLabel.type}</p>
          <strong title={contextLabel.name}>{contextLabel.name}</strong>
        </div>
        <div className="nowHeaderActions">
          {guestEnabled ? (
            <IconButton
              variant="glass"
              size="sm"
              active={guestQrOpen}
              onClick={onOpenGuestQr}
              title="Guest Queue"
              aria-label="Guest Queue"
            >
              <QrCode size={18} />
            </IconButton>
          ) : null}
          <IconButton
            variant="glass"
            size="sm"
            active={queueOpen}
            onClick={() => setQueueOpen((open) => !open)}
            title="Queue"
            aria-label="Queue"
            aria-expanded={queueOpen}
          >
            <ListOrdered size={18} />
          </IconButton>
        </div>
      </div>

      <div className="nowHero">
        <div className="nowHeroInner">
          {image ? (
            <BlendImage
              className="cover"
              imageKey={item?.id || image.url}
              src={image.url}
              alt={item?.name || ""}
            />
          ) : (
            <div className="cover emptyCover" />
          )}
          <div className="nowTrackInfo" key={item?.id || item?.name}>
            <h1 title={item?.name}>{item?.name}</h1>
            <p title={artists(item)}>{artists(item)}</p>
            <small title={item?.album?.name || readableType(item)}>
              {item?.album?.name || readableType(item)}
            </small>
            {item?.requestedBy ? (
              <span className="requestedByBadge">
                Requested by {item.requestedBy}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <QueueOverlay
        open={queueOpen}
        items={queueItems}
        onClose={() => setQueueOpen(false)}
        onPlayTrack={playQueueTrack}
      />

      <DeviceConnectHint
        deviceName={deviceName}
        visible={focusActive && deviceHintVisible}
      />

      <UpNextCue track={nextTrack} visible={upNextVisible} />

      <div className="nowControls">
        <div className="rangeRow">
          <span>{formatMs(progress)}</span>
          <input
            aria-label="Seek"
            type="range"
            min="0"
            max={duration || 1}
            value={Math.min(progress, duration || 1)}
            onChange={(event) =>
              onCommand("/api/player/seek", { positionMs: Number(event.target.value) })
            }
          />
          <span>{formatMs(duration)}</span>
        </div>

        <div className="controlRow">
          <IconButton
            variant="glyph"
            size="sm"
            active={saved}
            aria-pressed={saved}
            onClick={onToggleSaved}
            disabled={!canSave}
            title={saved ? "Remove from Liked Songs" : "Save to Liked Songs"}
            aria-label={saved ? "Remove from Liked Songs" : "Save to Liked Songs"}
          >
            <Heart size={16} fill={saved ? "currentColor" : "none"} />
          </IconButton>
          <IconButton
            variant="glyph"
            size="sm"
            active={Boolean(player?.shuffle_state)}
            aria-pressed={Boolean(player?.shuffle_state)}
            onClick={() => onCommand("/api/player/shuffle", { state: !player?.shuffle_state })}
            title="Shuffle"
            aria-label="Shuffle"
          >
            <Shuffle size={16} />
          </IconButton>
          <button
            type="button"
            className="transportBtn"
            onClick={() => onCommand("/api/player/previous")}
            title="Previous"
            aria-label="Previous"
          >
            <SkipBack size={22} />
          </button>
          <button
            type="button"
            className="centerPlay"
            onClick={() =>
              player?.is_playing
                ? onCommand("/api/player/pause", null, "PUT")
                : onCommand("/api/player/play", {}, "PUT")
            }
            title={player?.is_playing ? "Pause" : "Play"}
            aria-label={player?.is_playing ? "Pause" : "Play"}
          >
            {player?.is_playing ? <Pause size={20} /> : <Play size={22} />}
          </button>
          <button
            type="button"
            className="transportBtn"
            onClick={() => onCommand("/api/player/next")}
            title="Next"
            aria-label="Next"
          >
            <SkipForward size={22} />
          </button>
          <IconButton
            variant="glyph"
            size="sm"
            active={repeat !== "off"}
            aria-pressed={repeat !== "off"}
            onClick={() => onCommand("/api/player/repeat", { state: nextRepeat(repeat) })}
            title="Repeat"
            aria-label="Repeat"
          >
            {repeat === "track" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </IconButton>
          {radioEnabled ? (
            <IconButton
              variant="glyph"
              size="sm"
              onClick={onStartRadio}
              disabled={!canRadio || radioLoading}
              title="Song Radio"
              aria-label="Song Radio"
            >
              {radioLoading ? <Loader2 size={16} className="guestSpin" /> : <Radio size={16} />}
            </IconButton>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function UpNextCue({ track, visible }) {
  const [displayedTrack, setDisplayedTrack] = useState(track || null);

  useLayoutEffect(() => {
    if (visible && track) {
      setDisplayedTrack(track);
    }
  }, [track, visible]);

  if (!displayedTrack) return null;
  const art = largestImage(displayedTrack.album?.images || displayedTrack.images || []);
  const artistLine = [
    artists(displayedTrack),
    displayedTrack.requestedBy ? `Requested by ${displayedTrack.requestedBy}` : ""
  ].filter(Boolean).join(" · ");

  return (
    <div
      className={`upNextCue ${visible ? "is-visible" : ""}`}
      aria-hidden={!visible}
    >
      <div className="upNextMeta">
        <span className="upNextEyebrow">Up next</span>
        <strong className="upNextTitle">{displayedTrack.name}</strong>
        {artistLine ? <small className="upNextArtist">{artistLine}</small> : null}
      </div>
      {art
        ? <img className="upNextArt" src={art.url} alt="" draggable={false} />
        : <div className="upNextArt emptyCover" />
      }
    </div>
  );
}

function DeviceConnectHint({ deviceName, visible }) {
  return (
    <div
      className={`deviceHint ${visible ? "is-visible" : ""}`}
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
    >
      <div className="deviceHintScreen">
        <div className="deviceHintMark">
          <Speaker size={40} strokeWidth={1.25} />
        </div>
        <p className="deviceHintEyebrow">Spotify Connect</p>
        <h1 className="deviceHintTitle">Connect from the Spotify app</h1>
        <p className="deviceHintDevice">
          <span>Device</span>
          <strong>{deviceName}</strong>
        </p>
        <ul className="deviceHintSteps">
          <li>
            <span className="deviceHintStepNum">1</span>
            <span className="deviceHintStepText">
              Open Spotify on your phone or computer
            </span>
          </li>
          <li>
            <span className="deviceHintStepNum">2</span>
            <span className="deviceHintStepText">
              Tap the speaker icon at the bottom of the player
            </span>
          </li>
          <li>
            <span className="deviceHintStepNum">3</span>
            <span className="deviceHintStepText">
              Choose <em>{deviceName}</em> to play here
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}

function LibraryView({ sections, searchActive, authenticated, onPlay, onDetail }) {
  return (
    <section className="libraryView">
      <div className="libraryScroll">
        {!authenticated ? (
          <EmptyState
            variant="hero"
            icon={<Disc3 size={44} />}
            eyebrow="Spotify Kiosk"
            title="Ready to play"
            description="Log in, search, or connect from Spotify."
          />
        ) : null}
        {authenticated && !sections.length ? (
          <EmptyState
            variant="compact"
            icon={<Library size={34} />}
            eyebrow={searchActive ? "No results" : "Library"}
            title={searchActive ? "Try another search" : "Ready to play"}
          />
        ) : null}
        {sections.map((section) => (
          <MediaSection
            key={section.title}
            section={section}
            onPlay={onPlay}
            onDetail={onDetail}
          />
        ))}
      </div>
    </section>
  );
}

function AllPlaylistsView({ items, loading, onBack, onPlay, onDetail }) {
  return (
    <section className="playlistsView">
      <div className="playlistsScroll">
        <div className="playlistsHeader">
          <IconButton
            variant="glass"
            size="sm"
            round
            onClick={onBack}
            title="Back"
            aria-label="Back"
          >
            <ChevronLeft size={20} />
          </IconButton>
          <div>
            <h1>Your Playlists</h1>
            <p>
              {loading
                ? "Loading playlists…"
                : `${items.length} playlists · sorted by recently played`}
            </p>
          </div>
        </div>
        <div className="playlistsGrid">
          {items.map((item, index) => (
            <MediaTile
              key={`all-playlist-${item.id || item.uri || index}`}
              item={item}
              onPlay={onPlay}
              onDetail={onDetail}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function MediaSection({ section, onPlay, onDetail }) {
  const isWide = section.layout === "wide";
  return (
    <div className={`section ${isWide ? "wideSection" : ""}`}>
      <div className="sectionHeader">
        {section.onHeaderClick ? (
          <button
            type="button"
            className="sectionHeaderBtn"
            onClick={section.onHeaderClick}
          >
            <h2>{section.title}</h2>
            <span className="sectionSeeAll" aria-hidden>
              <ChevronRight size={14} strokeWidth={2} />
            </span>
          </button>
        ) : (
          <h2>{section.title}</h2>
        )}
      </div>
      <div className={`rail ${isWide ? "wideRail" : ""}`} data-scroll="x">
        {section.items.map((item, index) => (
          <MediaTile
            key={`${section.title}-${item.id || item.uri || item.played_at || index}`}
            item={item}
            compact={isWide}
            onPlay={onPlay}
            onDetail={onDetail}
          />
        ))}
      </div>
    </div>
  );
}

function Detail({ detail, onPlay, onQueueTrack, onBack, onDetail }) {
  if (!detail) return null;
  if (detail.kind === "artists") {
    return (
      <ArtistDetail
        data={detail.data}
        onPlay={onPlay}
        onQueueTrack={onQueueTrack}
        onBack={onBack}
        onDetail={onDetail}
      />
    );
  }
  return (
    <CollectionDetail
      detail={detail}
      onPlay={onPlay}
      onQueueTrack={onQueueTrack}
      onBack={onBack}
    />
  );
}

function extractCollectionTracks(detail) {
  const data = detail?.data;
  if (!data) return [];
  if (detail.kind === "playlists") {
    const rows = data.tracks?.items || data.items?.items || [];
    return rows.map((row) => row?.track || row?.item || null).filter(Boolean);
  }
  if (detail.kind === "albums") {
    return (data.tracks?.items || data.items?.items || []).filter(Boolean);
  }
  return [];
}

function DetailTrackList({ tracks, showArt, onSelectTrack, onQueueTrack }) {
  const [queueingKey, setQueueingKey] = useState("");
  const [queuedKeys, setQueuedKeys] = useState(() => new Set());
  const timersRef = useRef(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const handleQueue = async (track, rowKey) => {
    if (!onQueueTrack || !track?.uri || queueingKey === rowKey) return;
    setQueueingKey(rowKey);
    const ok = await onQueueTrack(track);
    setQueueingKey((current) => (current === rowKey ? "" : current));
    if (!ok) return;
    setQueuedKeys((prev) => {
      const next = new Set(prev);
      next.add(rowKey);
      return next;
    });
    const existingTimer = timersRef.current.get(rowKey);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
      timersRef.current.delete(rowKey);
      setQueuedKeys((prev) => {
        if (!prev.has(rowKey)) return prev;
        const next = new Set(prev);
        next.delete(rowKey);
        return next;
      });
    }, 3000);
    timersRef.current.set(rowKey, timer);
  };

  if (!tracks.length) {
    return <p className="detailEmpty">No tracks available.</p>;
  }

  return (
    <div className="trackList">
      {tracks.map((track, index) => {
        const rowKey = `${track.id || track.uri || index}-${index}`;
        const canQueue = Boolean(track.uri?.startsWith("spotify:track:"));
        const isQueued = queuedKeys.has(rowKey);
        const isBusy = queueingKey === rowKey;
        const art = showArt ? largestImage(track.album?.images || track.images || []) : null;
        return (
          <TrackRow
            key={rowKey}
            index={showArt ? null : index + 1}
            showArt={showArt}
            artUrl={art?.url || ""}
            artSize="sm"
            title={track.name}
            subtitle={artists(track) || track.album?.name || ""}
            duration={track.duration_ms > 0 ? formatMs(track.duration_ms) : ""}
            onSelect={() => onSelectTrack(track)}
            trailing={
              canQueue ? (
                <button
                  type="button"
                  className={`uiTrackQueueBtn ${isQueued ? "is-queued" : ""}`}
                  disabled={isBusy}
                  onClick={() => handleQueue(track, rowKey)}
                  title={isQueued ? "Queued" : "Add to queue"}
                  aria-label={isQueued ? `Queued ${track.name}` : `Queue ${track.name}`}
                >
                  {isBusy ? (
                    <Loader2 size={15} className="guestSpin" />
                  ) : isQueued ? (
                    <Check size={16} />
                  ) : (
                    <ListPlus size={16} />
                  )}
                </button>
              ) : null
            }
          />
        );
      })}
    </div>
  );
}

function CollectionDetail({ detail, onPlay, onQueueTrack, onBack }) {
  const data = detail.data;
  const image = largestImage(data.images || data.album?.images || []);
  const uri = data.uri;
  const tracks = extractCollectionTracks(detail);
  const subtitle = artists(data) || data.owner?.display_name || readableType(data);
  const playCollectionTrack = (track) => {
    if (
      uri &&
      (detail.kind === "playlists" || detail.kind === "albums") &&
      track?.uri?.startsWith("spotify:track:")
    ) {
      onPlay("/api/player/play", { contextUri: uri, offset: { uri: track.uri } }, "PUT");
      return;
    }
    onPlay("/api/player/play", { uri: track.uri }, "PUT");
  };

  return (
    <section className="detail">
      <div className="detailHero">
        <IconButton
          variant="glass"
          size="sm"
          round
          onClick={onBack}
          title="Back"
          aria-label="Back"
        >
          <ChevronLeft size={20} />
        </IconButton>
        {image
          ? <img src={image.url} alt="" draggable={false} />
          : <div className="tileArt" />
        }
        <div>
          <p className="eyebrow">{detail.kind.replace(/s$/, "")}</p>
          <h1>{data.name}</h1>
          <p>
            {subtitle}
            {tracks.length ? ` · ${tracks.length} tracks` : ""}
          </p>
          <button
            className="primaryAction"
            onClick={() => onPlay("/api/player/play", { contextUri: uri }, "PUT")}
          >
            <Play size={14} /> Play
          </button>
        </div>
      </div>
      <DetailTrackList
        tracks={tracks}
        showArt={detail.kind === "playlists"}
        onSelectTrack={playCollectionTrack}
        onQueueTrack={onQueueTrack}
      />
    </section>
  );
}

function ArtistDetail({ data, onPlay, onQueueTrack, onBack, onDetail }) {
  const image = largestImage(data.images || []);
  const albums = data.albums || [];
  const topTracks = data.topTracks || [];
  const genres = data.genres?.slice(0, 3).join(" · ");

  return (
    <section className="detail">
      <div className="detailHero">
        <IconButton
          variant="glass"
          size="sm"
          round
          onClick={onBack}
          title="Back"
          aria-label="Back"
        >
          <ChevronLeft size={20} />
        </IconButton>
        {image
          ? <img src={image.url} alt="" draggable={false} />
          : <div className="tileArt" />
        }
        <div>
          <p className="eyebrow">Artist</p>
          <h1>{data.name}</h1>
          {genres ? <p>{genres}</p> : null}
          {data.uri ? (
            <button
              className="primaryAction"
              onClick={() => onPlay("/api/player/play", { contextUri: data.uri }, "PUT")}
            >
              <Play size={14} /> Play artist
            </button>
          ) : null}
        </div>
      </div>

      {albums.length ? (
        <div className="detailSection">
          <h2 className="detailSectionHeader">Albums & singles</h2>
          <div className="rail" data-scroll="x">
            {albums.map((album) => (
              <MediaTile
                key={album.id}
                item={album}
                onPlay={onPlay}
                onDetail={onDetail}
              />
            ))}
          </div>
        </div>
      ) : null}

      {topTracks.length ? (
        <div className="detailSection">
          <h2 className="detailSectionHeader">Popular</h2>
          <DetailTrackList
            tracks={topTracks}
            showArt={false}
            onSelectTrack={(track) => onPlay("/api/player/play", { uri: track.uri }, "PUT")}
            onQueueTrack={onQueueTrack}
          />
        </div>
      ) : null}
    </section>
  );
}

function MediaTile({ item, compact, onPlay, onDetail }) {
  const media = item.track || item;
  const image = largestImage(media.album?.images || media.images || []);
  const type = media.type || "track";
  const open = () => {
    if (type === "track" && media.uri) {
      onPlay("/api/player/play", { uri: media.uri }, "PUT");
      return;
    }
    if (media.id && (type === "album" || type === "playlist" || type === "artist")) {
      onDetail(`${type}s`, media.id);
      return;
    }
    if (media.uri) {
      onPlay("/api/player/play", { contextUri: media.uri }, "PUT");
    }
  };
  return (
    <button type="button" className={`tile ${compact ? "compactTile" : ""}`} onClick={open}>
      {image
        ? <img className="tileArt" src={image.url} alt="" draggable={false} />
        : <div className="tileArt" />
      }
      <span title={media.name}>{media.name}</span>
      <small>{artists(media) || media.owner?.display_name || readableType(media) || type}</small>
    </button>
  );
}

function buildSections(home, searchResults, { onOpenAllPlaylists } = {}) {
  const sections = [];
  if (searchResults) {
    addSection(sections, "Tracks", searchResults.tracks?.items);
    addSection(sections, "Albums", searchResults.albums?.items);
    addSection(sections, "Artists", searchResults.artists?.items);
    addSection(sections, "Playlists", searchResults.playlists?.items?.filter(Boolean));
    return sections;
  }
  addSection(sections, "Your Playlists", home?.playlists?.items, {
    onHeaderClick: onOpenAllPlaylists,
    total: home?.playlists?.total
  });
  addSection(sections, "Recently Played", home?.recent?.items);
  addSection(sections, "Top Tracks", home?.topTracks?.items);
  addSection(sections, "Top Artists", home?.topArtists?.items);
  return sections;
}

function addSection(sections, title, items = [], options = {}) {
  const cleaned = items?.filter(Boolean) || [];
  if (cleaned.length) sections.push({ title, items: cleaned, ...options });
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(isGuestPath() ? <GuestApp /> : <App />);
}
