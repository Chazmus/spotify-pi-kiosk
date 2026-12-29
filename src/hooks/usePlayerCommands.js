import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { demoCommand } from "../lib/demoData.js";
import { applyPlayerOptimistic, shouldOpenNowPlaying } from "../lib/playerState.js";

export function usePlayerCommands({
  isDemo,
  player,
  item,
  setPlayer,
  schedulePlayerRefresh,
  onInteract,
  onShowNow,
  onResetHomeStale,
  onQueueRefresh,
  onError,
  onClearError,
  onNotice
}) {
  const [radioLoading, setRadioLoading] = useState(false);
  const radioQueueTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(radioQueueTimerRef.current), []);

  const command = useCallback(async (url, body, method = "POST") => {
    onInteract();
    if (isDemo) {
      setPlayer((current) =>
        applyPlayerOptimistic(demoCommand(current, url, body), url, body)
      );
      if (shouldOpenNowPlaying(url)) onShowNow();
      return;
    }

    const snapshot = player;
    setPlayer((current) => applyPlayerOptimistic(current, url, body));
    if (shouldOpenNowPlaying(url)) {
      onResetHomeStale();
      onShowNow();
    }

    try {
      await api(url, {
        method,
        body: body ? JSON.stringify(body) : undefined
      });
      schedulePlayerRefresh([400, 1200]);
      onClearError();
    } catch (apiError) {
      setPlayer(snapshot);
      onError(apiError.message);
      schedulePlayerRefresh([600]);
    }
  }, [isDemo, onClearError, onError, onInteract, onResetHomeStale, onShowNow, player, schedulePlayerRefresh, setPlayer]);

  const playTrack = useCallback(async (track) => {
    if (!track?.uri) return;
    onInteract();
    if (isDemo) {
      setPlayer((current) =>
        applyPlayerOptimistic(
          demoCommand(current, "/api/player/play", { uri: track.uri }),
          "/api/player/play",
          { uri: track.uri }
        )
      );
      onShowNow();
      return;
    }
    const snapshot = player;
    setPlayer((current) =>
      current ? { ...current, item: track, is_playing: true } : current
    );
    onResetHomeStale();
    onShowNow();
    try {
      await api("/api/player/play", {
        method: "PUT",
        body: JSON.stringify({ uri: track.uri })
      });
      schedulePlayerRefresh([400, 1200]);
      onClearError();
    } catch (apiError) {
      setPlayer(snapshot);
      onError(apiError.message);
      schedulePlayerRefresh([600]);
    }
  }, [isDemo, onClearError, onError, onInteract, onResetHomeStale, onShowNow, player, schedulePlayerRefresh, setPlayer]);

  const startSongRadio = useCallback(async () => {
    if (!item?.uri?.startsWith("spotify:track:") || radioLoading) return;
    onInteract();
    if (isDemo) {
      setPlayer((current) =>
        current
          ? {
              ...current,
              context_label: { type: "song radio", name: item.name }
            }
          : current
      );
      onNotice(`Song Radio · ${item.name}`);
      return;
    }
    setRadioLoading(true);
    try {
      await api("/api/player/radio", {
        method: "POST",
        body: JSON.stringify({ uri: item.uri, name: item.name })
      });
      onClearError();
      setPlayer((current) =>
        current
          ? {
              ...current,
              context_label: { type: "song radio", name: item.name }
            }
          : current
      );
      onNotice(`Song Radio · ${item.name}`);
      schedulePlayerRefresh([600, 1800, 3500]);
      onQueueRefresh();
      clearTimeout(radioQueueTimerRef.current);
      radioQueueTimerRef.current = setTimeout(() => {
        onQueueRefresh();
      }, 1800);
    } catch (apiError) {
      onError(apiError.message);
    } finally {
      setRadioLoading(false);
    }
  }, [isDemo, item?.name, item?.uri, onClearError, onError, onInteract, onNotice, onQueueRefresh, radioLoading, schedulePlayerRefresh, setPlayer]);

  const queueTrack = useCallback(async (track) => {
    if (!track?.uri) return false;
    onInteract();
    if (isDemo) {
      onNotice(`Queued ${track.name}`);
      return true;
    }
    try {
      await api("/api/player/queue", {
        method: "POST",
        body: JSON.stringify({ uri: track.uri })
      });
      onClearError();
      onQueueRefresh();
      onNotice(`Queued ${track.name}`);
      return true;
    } catch (apiError) {
      onError(apiError.message);
      return false;
    }
  }, [isDemo, onClearError, onError, onInteract, onNotice, onQueueRefresh]);

  const toggleSaved = useCallback(async () => {
    const trackId = item?.id;
    if (!trackId || item?.type === "episode") return;
    onInteract();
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
      onClearError();
    } catch (apiError) {
      setPlayer(snapshot);
      onError(apiError.message);
    }
  }, [isDemo, item?.id, item?.saved, item?.type, onClearError, onError, onInteract, player, setPlayer]);

  return {
    radioLoading,
    command,
    playTrack,
    startSongRadio,
    queueTrack,
    toggleSaved
  };
}
