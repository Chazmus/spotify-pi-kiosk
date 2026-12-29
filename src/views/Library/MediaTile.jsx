import { artists, largestImage, readableType } from "../../lib/format.js";
import "./MediaTile.css";

export function MediaTile({ item, compact, onPlay, onDetail }) {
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
