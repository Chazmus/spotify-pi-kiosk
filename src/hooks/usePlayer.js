import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { demoPlayer } from "../lib/demoData.js";
import {
  applyLocalPlayerHint,
  localPlayerRefreshDelays,
  localPlayerShouldShowNow,
  mergePlayerState
} from "../lib/playerState.js";

const REFRESH_PLAYING_MS = 5000;
const REFRESH_IDLE_MS = 10000;

export function usePlayer({
  isDemo,
  demoMode,
  onConfig,
  onError,
  onClearError,
  onGuestNotice,
  onQueueRefresh,
  onShowNow
}) {
  const [player, setPlayer] = useState(null);
  const playerRefreshId = useRef(0);
  const refreshTimersRef = useRef([]);
  const lastPlaybackAtRef = useRef(0);

  const isPlaying = Boolean(player?.is_playing);

  const cancelScheduledRefreshes = useCallback(() => {
    refreshTimersRef.current.forEach((timer) => clearTimeout(timer));
    refreshTimersRef.current = [];
  }, []);

  const refreshPlayer = useCallback(async (syncEpoch) => {
    if (isDemo) return;
    const requestId = syncEpoch ?? ++playerRefreshId.current;
    try {
      const state = await api("/api/player/state");
      if (requestId !== playerRefreshId.current) return;
      setPlayer((current) => {
        const next = mergePlayerState(current, state, lastPlaybackAtRef.current);
        if (next?.item || next?.is_playing) {
          lastPlaybackAtRef.current = Date.now();
        }
        return next;
      });
      onClearError?.();
    } catch (apiError) {
      if (requestId !== playerRefreshId.current) return;
      onError?.(apiError.message);
    }
  }, [isDemo, onClearError, onError]);

  const schedulePlayerRefresh = useCallback((delays = [0]) => {
    if (isDemo) return;
    cancelScheduledRefreshes();
    const syncEpoch = ++playerRefreshId.current;
    delays.forEach((delay) => {
      const timer = setTimeout(() => {
        refreshTimersRef.current = refreshTimersRef.current.filter((id) => id !== timer);
        refreshPlayer(syncEpoch);
      }, delay);
      refreshTimersRef.current.push(timer);
    });
  }, [cancelScheduledRefreshes, isDemo, refreshPlayer]);

  useEffect(() => {
    if (isDemo) {
      setPlayer(demoMode === "now" ? demoPlayer() : null);
      return;
    }
    api("/api/config").then(onConfig).catch((apiError) => onError?.(apiError.message));
    refreshPlayer();
  }, [demoMode, isDemo, onConfig, onError, refreshPlayer]);

  useEffect(() => {
    if (isDemo) return undefined;
    const interval = setInterval(
      refreshPlayer,
      isPlaying ? REFRESH_PLAYING_MS : REFRESH_IDLE_MS
    );
    return () => clearInterval(interval);
  }, [isDemo, isPlaying, refreshPlayer]);

  useEffect(() => {
    if (isDemo) return undefined;
    const source = new EventSource("/api/events");
    const refreshFromSpotify = (delays = [600, 1800]) =>
      schedulePlayerRefresh(delays);

    const refreshFromLocalPlayer = (event) => {
      let payload = null;
      try {
        payload = JSON.parse(event.data)?.payload || null;
      } catch (_error) {
        payload = null;
      }
      setPlayer((current) => {
        const hinted = applyLocalPlayerHint(current, payload);
        if (hinted?.item || hinted?.is_playing) {
          lastPlaybackAtRef.current = Date.now();
        }
        return hinted;
      });
      if (localPlayerShouldShowNow(payload)) {
        onShowNow?.();
      }
      refreshFromSpotify(localPlayerRefreshDelays(payload));
    };

    source.addEventListener("connect-device", refreshFromLocalPlayer);
    source.addEventListener("raspotify", refreshFromLocalPlayer);
    source.addEventListener("player-state", (event) => {
      try {
        const state = JSON.parse(event.data)?.payload ?? null;
        setPlayer((current) => {
          const next = mergePlayerState(current, state, lastPlaybackAtRef.current);
          if (next?.item || next?.is_playing) {
            lastPlaybackAtRef.current = Date.now();
          }
          return next;
        });
        if (state?.item || state?.is_playing) {
          onShowNow?.();
        }
      } catch (_error) {
      }
    });
    source.addEventListener("player-command", () => refreshFromSpotify([400, 1200]));
    source.addEventListener("guest-queue", (event) => {
      let payload = null;
      try {
        payload = JSON.parse(event.data)?.payload || null;
      } catch (_error) {
        payload = null;
      }
      const who = payload?.requestedBy || "Guest";
      const trackName = payload?.trackName || "";
      onGuestNotice?.(
        trackName ? `${who} queued ${trackName}` : `${who} added a song to the queue`
      );
      onQueueRefresh?.();
      refreshFromSpotify([500, 1800]);
    });
    source.addEventListener("auth", () => {
      api("/api/config").then(onConfig).catch(() => {});
      refreshFromSpotify();
    });
    source.onerror = () => refreshFromSpotify([800, 2000]);

    return () => {
      cancelScheduledRefreshes();
      source.close();
    };
  }, [cancelScheduledRefreshes, isDemo, onConfig, onGuestNotice, onQueueRefresh, onShowNow, schedulePlayerRefresh]);

  return {
    player,
    setPlayer,
    refreshPlayer,
    schedulePlayerRefresh,
    cancelScheduledRefreshes
  };
}
