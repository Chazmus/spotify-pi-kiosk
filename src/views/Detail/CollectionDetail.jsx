import { ChevronLeft, Play } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { artists, largestImage, readableType } from "../../lib/format.js";
import { DetailTrackList } from "./DetailTrackList.jsx";
import "./DetailView.css";

function extractCollectionTracks(detail) {
  const data = detail?.data;
  if (!data) return [];
  if (detail.kind === "playlists") {
    const rows = data.tracks?.items || data.items?.items || [];
    return rows.map((row) => row?.track || row?.item || null).filter(Boolean);
  }
  if (detail.kind === "albums") {
    return (data.tracks?.items || data.items?.items || []).filter(Boolean);
  }
  return [];
}

export function CollectionDetail({ detail, onPlay, onQueueTrack, onBack }) {
  const data = detail.data;
  const image = largestImage(data.images || data.album?.images || []);
  const uri = data.uri;
  const tracks = extractCollectionTracks(detail);
  const subtitle = artists(data) || data.owner?.display_name || readableType(data);
  const playCollectionTrack = (track) => {
    if (
      uri &&
      (detail.kind === "playlists" || detail.kind === "albums") &&
      track?.uri?.startsWith("spotify:track:")
    ) {
      onPlay("/api/player/play", { contextUri: uri, offset: { uri: track.uri } }, "PUT");
      return;
    }
    onPlay("/api/player/play", { uri: track.uri }, "PUT");
  };

  return (
    <section className="detail">
      <div className="detailHero">
        <IconButton
          variant="glass"
          size="sm"
          round
          onClick={onBack}
          title="Back"
          aria-label="Back"
        >
          <ChevronLeft size={20} />
        </IconButton>
        {image
          ? <img src={image.url} alt="" draggable={false} />
          : <div className="tileArt" />
        }
        <div>
          <p className="eyebrow">{detail.kind.replace(/s$/, "")}</p>
          <h1>{data.name}</h1>
          <p>
            {subtitle}
            {tracks.length ? ` · ${tracks.length} tracks` : ""}
          </p>
          <button
            type="button"
            className="primaryAction"
            onClick={() => onPlay("/api/player/play", { contextUri: uri }, "PUT")}
          >
            <Play size={14} /> Play
          </button>
        </div>
      </div>
      <DetailTrackList
        tracks={tracks}
        showArt={detail.kind === "playlists"}
        onSelectTrack={playCollectionTrack}
        onQueueTrack={onQueueTrack}
      />
    </section>
  );
}
