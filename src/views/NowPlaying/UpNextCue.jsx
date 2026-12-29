import { useLayoutEffect, useState } from "react";
import { artists, largestImage } from "../../lib/format.js";
import "./UpNextCue.css";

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
