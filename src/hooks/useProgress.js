import { useLayoutEffect, useRef } from "react";

const PROGRESS_DRIFT_MS = 2500;

export function useProgress(player, now) {
  const baseRef = useRef(0);
  const anchorRef = useRef(Date.now());
  const trackIdRef = useRef(null);
  const playingRef = useRef(false);

  const serverProgress = player?.progress_ms ?? 0;
  const trackId = player?.item?.id ?? null;
  const playing = Boolean(player?.is_playing);

  useLayoutEffect(() => {
    if (trackId !== trackIdRef.current) {
      trackIdRef.current = trackId;
      baseRef.current = serverProgress;
      anchorRef.current = Date.now();
      playingRef.current = playing;
      return;
    }

    if (playing !== playingRef.current) {
      playingRef.current = playing;
      baseRef.current = serverProgress;
      anchorRef.current = Date.now();
      return;
    }

    if (!playing) {
      baseRef.current = serverProgress;
      return;
    }

    const estimated = baseRef.current + (Date.now() - anchorRef.current);
    if (Math.abs(serverProgress - estimated) >= PROGRESS_DRIFT_MS) {
      baseRef.current = serverProgress;
      anchorRef.current = Date.now();
    }
  }, [trackId, playing, serverProgress]);

  if (!playing) return serverProgress;
  return baseRef.current + (now - anchorRef.current);
}
