import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus, Volume2 } from "lucide-react";
import "./VolumeStrip.css";

export function VolumeStrip({ remoteVolume = 50, visible, onActivity, onCommitVolume }) {
  const [volumeValue, setVolumeValue] = useState(remoteVolume);
  const lastCommittedVolume = useRef(remoteVolume);
  const isDraggingVolumeRef = useRef(false);
  const latestVolumeRef = useRef(remoteVolume);

  useEffect(() => {
    if (isDraggingVolumeRef.current) return;
    setVolumeValue(remoteVolume);
    latestVolumeRef.current = remoteVolume;
    lastCommittedVolume.current = remoteVolume;
  }, [remoteVolume]);

  const commitVolume = useCallback((value = latestVolumeRef.current) => {
    const percent = Math.max(0, Math.min(100, Math.round(Number(value))));
    isDraggingVolumeRef.current = false;
    latestVolumeRef.current = percent;
    setVolumeValue(percent);
    if (percent === lastCommittedVolume.current) {
      onActivity();
      return;
    }
    lastCommittedVolume.current = percent;
    onCommitVolume(percent);
    onActivity();
  }, [onActivity, onCommitVolume]);

  const stepVolume = useCallback((delta) => {
    commitVolume(latestVolumeRef.current + delta);
  }, [commitVolume]);

  return (
    <div className={`volumeStrip ${visible ? "is-visible" : ""}`}>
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
            onActivity();
          }}
          onTouchStart={() => {
            isDraggingVolumeRef.current = true;
            onActivity();
          }}
          onChange={(event) => {
            const next = Number(event.currentTarget.value);
            latestVolumeRef.current = next;
            setVolumeValue(next);
            onActivity();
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
  );
}
