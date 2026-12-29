import { useEffect, useRef, useState } from "react";
import { Check, ListPlus, Loader2 } from "lucide-react";
import { TrackRow } from "../../components/TrackRow.jsx";
import { artists, formatMs, largestImage } from "../../lib/format.js";
import "./DetailView.css";

export function DetailTrackList({ tracks, showArt, onSelectTrack, onQueueTrack }) {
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
