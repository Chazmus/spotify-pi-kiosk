import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { BlendImage } from "./components/BlendImage.jsx";
import { EmptyState } from "./components/EmptyState.jsx";
import { SideControls } from "./components/SideControls.jsx";
import { Toast } from "./components/Toast.jsx";
import { useBrowseNavigation } from "./hooks/useBrowseNavigation.js";
import { useDisplayTimers } from "./hooks/useDisplayTimers.js";
import { usePageTransition } from "./hooks/usePageTransition.js";
import { usePlayer } from "./hooks/usePlayer.js";
import { usePlayerCommands } from "./hooks/usePlayerCommands.js";
import { useProgress } from "./hooks/useProgress.js";
import { useScrollGestures } from "./hooks/useScrollGestures.js";
import { useToast } from "./hooks/useToast.js";
import { useWakeLock } from "./hooks/useWakeLock.js";
import { demoConfig } from "./lib/demoData.js";
import { readDemoMode } from "./lib/demoMode.js";
import { largestImage } from "./lib/format.js";
import { DetailView } from "./views/Detail/DetailView.jsx";
import { GuestQrOverlay } from "./views/Guest/GuestQrOverlay.jsx";
import { AllPlaylistsView } from "./views/Library/AllPlaylistsView.jsx";
import { LibraryView } from "./views/Library/LibraryView.jsx";
import { SearchOverlay } from "./views/Library/SearchOverlay.jsx";
import { NowPlaying } from "./views/NowPlaying/NowPlaying.jsx";
import "./App.css";

export function App() {
  const demoMode = useMemo(() => readDemoMode(window.location.search), []);
  const isDemo = demoMode !== null;
  const [config, setConfig] = useState(null);
  const [view, setView] = useState("library");
  const [guestQrOpen, setGuestQrOpen] = useState(false);
  const [queueRefreshTick, setQueueRefreshTick] = useState(0);
  const [lastInteraction, setLastInteraction] = useState(Date.now());
  const { toast: errorToast, showToast: showErrorToast, clearToast: clearError } = useToast({
    errorDurationMs: 8000,
    dedupeWindowMs: 8000
  });
  const { toast: noticeToast, showToast: showNoticeToast, clearToast: clearGuestNotice } = useToast({
    durationMs: 4500
  });
  const showError = useCallback((message) => showErrorToast(message, "error"), [showErrorToast]);
  const showGuestNotice = useCallback((message) => showNoticeToast(message, "notice"), [showNoticeToast]);
  const interact = useCallback(() => setLastInteraction(Date.now()), []);
  const handleQueueRefresh = useCallback(() => setQueueRefreshTick((tick) => tick + 1), []);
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

  const { now, interactOnMove, dimmed, blackedOut, nowFocusMode } = useDisplayTimers({
    isDemo,
    view,
    setView,
    isPlaying,
    hasPlayback,
    guestQrOpen,
    lastInteraction,
    onInteract: interact
  });

  const progress = useProgress(player, now);
  useWakeLock(isPlaying && !blackedOut);
  useScrollGestures();

  const browse = useBrowseNavigation({
    isDemo,
    authenticated: Boolean(config?.authenticated),
    view,
    setView,
    onInteract: interact,
    onError: showError,
    onClearError: clearError
  });

  const commands = usePlayerCommands({
    isDemo,
    player,
    item,
    setPlayer,
    schedulePlayerRefresh,
    onInteract: interact,
    onShowNow: handleShowNow,
    onResetHomeStale: browse.resetHomeStale,
    onQueueRefresh: handleQueueRefresh,
    onError: showError,
    onClearError: clearError,
    onNotice: showGuestNotice
  });

  useEffect(() => {
    if (!isDemo) return;
    setConfig(demoConfig());
    setView(demoMode === "now" ? "now" : "library");
  }, [demoMode, isDemo]);

  const openGuestQr = useCallback(() => {
    interact();
    browse.setSearchOpen(false);
    setGuestQrOpen(true);
  }, [browse, interact]);

  const closeGuestQr = useCallback(() => {
    interact();
    setGuestQrOpen(false);
  }, [interact]);

  const openNowPlaying = useCallback(() => {
    interact();
    browse.setSearchOpen(false);
    if (hasPlayback) setView("now");
  }, [browse, hasPlayback, interact]);

  const showSideControls = view !== "now" || !hasPlayback;
  const deviceName = config?.deviceName || player?.device?.name || "Spotify";
  const guestEnabled = Boolean(config?.guest?.enabled);
  const pageTransition = usePageTransition(view);

  if (blackedOut) {
    return <button type="button" className="blackout" aria-label="Wake display" onClick={interact} />;
  }

  return (
    <main
      className={`app ${dimmed ? "is-dimmed" : ""} ${nowFocusMode ? "is-now-focused" : ""} ${showSideControls ? "browseShell" : "nowShell"}`}
      onPointerDown={interact}
      onPointerMove={interactOnMove}
    >
      {backdropImage ? (
        <BlendImage className="backdrop" imageKey={`${item?.id || "track"}-${backdropImage.url}`} src={backdropImage.url} />
      ) : null}
      <div className="shade" />
      {showSideControls ? (
        <SideControls
          key="side-rail"
          hasPlayback={hasPlayback}
          searchActive={Boolean(browse.searchResults)}
          searchOpen={browse.searchOpen}
          guestEnabled={guestEnabled}
          guestQrOpen={guestQrOpen}
          onHome={browse.goHome}
          onSearch={browse.openSearch}
          onOpenGuestQr={openGuestQr}
          onNow={openNowPlaying}
        />
      ) : null}
      {browse.searchOpen ? (
        <SearchOverlay
          query={browse.query}
          setQuery={browse.setQuery}
          onSubmit={browse.runSearch}
          onClose={() => browse.setSearchOpen(false)}
          virtualKeyboardEnabled={config?.virtualKeyboardEnabled !== false}
        />
      ) : null}
      {guestQrOpen && guestEnabled ? (
        <GuestQrOverlay url={config?.guest?.url || ""} deviceName={deviceName} onClose={closeGuestQr} />
      ) : null}
      {!config?.configured ? (
        <EmptyState
          variant="panel"
          title="Spotify setup needed"
          description={<>Fill in <code>{config?.envFile || ".env"}</code> with your Spotify client ID and secret, then restart the server.</>}
        />
      ) : null}
      {config?.configured && !config?.authenticated ? (
        <EmptyState
          variant="panel"
          title="Connect Spotify"
          description="Authorize the Spotify Premium account for this stereo."
          action={<a className="loginLink" href="/api/auth/login"><LogIn size={15} /> Login with Spotify</a>}
        />
      ) : null}
      {errorToast ? (
        <Toast message={errorToast.message} tone="error" onDismiss={clearError} />
      ) : noticeToast ? (
        <Toast message={noticeToast.message} tone="notice" onDismiss={clearGuestNotice} />
      ) : null}
      {browse.loading ? <Loader2 className="spinner" size={20} /> : null}
      <div className="pageStack">
        {view === "now" && hasPlayback ? (
          <div className={`pageLayer pageLayer--${pageTransition}`}>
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
              radioLoading={commands.radioLoading}
              onOpenGuestQr={openGuestQr}
              onStartRadio={commands.startSongRadio}
              onCommand={commands.command}
              onPlayTrack={commands.playTrack}
              onToggleSaved={commands.toggleSaved}
              onLibrary={browse.goHome}
            />
          </div>
        ) : null}
        {view === "library" ? (
          <div className={`pageLayer pageLayer--${pageTransition}`}>
            <LibraryView sections={browse.sections} searchActive={Boolean(browse.searchResults)} authenticated={Boolean(config?.authenticated)} onPlay={commands.command} onDetail={browse.openDetail} />
          </div>
        ) : null}
        {view === "playlists" ? (
          <div className={`pageLayer pageLayer--${pageTransition}`}>
            <AllPlaylistsView items={browse.allPlaylists || browse.home?.playlists?.items || []} loading={browse.loading && !browse.allPlaylists} onBack={browse.goHome} onPlay={commands.command} onDetail={(kind, id) => browse.openDetail(kind, id, { returnView: "playlists" })} />
          </div>
        ) : null}
        {view === "detail" ? (
          <div className={`pageLayer pageLayer--${pageTransition}`}>
            <DetailView detail={browse.detail} onPlay={commands.command} onQueueTrack={commands.queueTrack} onBack={browse.backFromDetail} onDetail={(kind, id) => browse.openDetail(kind, id, { push: true })} />
          </div>
        ) : null}
      </div>
    </main>
  );
}
