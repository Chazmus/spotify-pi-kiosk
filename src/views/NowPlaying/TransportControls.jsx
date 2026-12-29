import {
  Heart,
  Loader2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward
} from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { formatMs } from "../../lib/format.js";
import { nextRepeat } from "../../lib/playerState.js";

export function TransportControls({
  item,
  player,
  progress,
  duration,
  radioEnabled,
  radioLoading,
  onStartRadio,
  onCommand,
  onToggleSaved
}) {
  const repeat = player?.repeat_state || "off";
  const saved = Boolean(item?.saved);
  const canSave = item?.type !== "episode" && Boolean(item?.id);
  const canRadio = radioEnabled && Boolean(item?.uri?.startsWith("spotify:track:"));
  const disallows = player?.actions?.disallows || {};
  const canShuffle = !disallows.toggling_shuffle;
  const canRepeat = !(disallows.toggling_repeat_context && disallows.toggling_repeat_track);

  return (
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
          disabled={!canShuffle}
          title={canShuffle ? "Shuffle" : "Shuffle unavailable"}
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
          disabled={!canRepeat}
          title={canRepeat ? "Repeat" : "Repeat unavailable"}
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
  );
}
