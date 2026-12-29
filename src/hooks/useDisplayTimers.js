import { useCallback, useEffect, useRef, useState } from "react";

const BROWSE_TIMEOUT_MS = 30000;
const NOW_FOCUS_TIMEOUT_MS = 15000;
const DIM_TIMEOUT_MS = 120000;
const BLACK_TIMEOUT_MS = 600000;
const INTERACT_MOVE_THROTTLE_MS = 400;

export function useDisplayTimers({
  isDemo,
  view,
  setView,
  isPlaying,
  hasPlayback,
  guestQrOpen,
  lastInteraction,
  onInteract
}) {
  const [now, setNow] = useState(Date.now());
  const wasPlayingRef = useRef(false);
  const lastInteractMove = useRef(0);

  const interactOnMove = useCallback(() => {
    const t = Date.now();
    if (t - lastInteractMove.current < INTERACT_MOVE_THROTTLE_MS) return;
    lastInteractMove.current = t;
    onInteract();
  }, [onInteract]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isDemo || hasPlayback || isPlaying) return undefined;
    const timeout = setTimeout(() => {
      setView((current) => (current === "now" ? "library" : current));
    }, 2000);
    return () => clearTimeout(timeout);
  }, [hasPlayback, isDemo, isPlaying, setView]);

  useEffect(() => {
    if (view === "now" || !isPlaying) return undefined;
    const timeout = setTimeout(() => setView("now"), BROWSE_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [view, isPlaying, lastInteraction, setView]);

  useEffect(() => {
    if (wasPlayingRef.current && !isPlaying && view === "now") {
      onInteract();
    }
    wasPlayingRef.current = isPlaying;
  }, [isPlaying, onInteract, view]);

  const idleFor = Date.now() - lastInteraction;
  const blackedOut = !isPlaying && idleFor > BLACK_TIMEOUT_MS;
  const dimmed = !isPlaying && idleFor > DIM_TIMEOUT_MS;
  const nowFocusMode =
    view === "now" && hasPlayback && isPlaying && !guestQrOpen && idleFor > NOW_FOCUS_TIMEOUT_MS;

  return { now, interactOnMove, dimmed, blackedOut, nowFocusMode };
}
