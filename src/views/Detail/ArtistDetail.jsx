import { ChevronLeft, Play } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { largestImage } from "../../lib/format.js";
import "../Library/MediaSection.css";
import { MediaTile } from "../Library/MediaTile.jsx";
import { DetailTrackList } from "./DetailTrackList.jsx";
import "./DetailView.css";

export function ArtistDetail({ data, onPlay, onQueueTrack, onBack, onDetail }) {
  const image = largestImage(data.images || []);
  const albums = data.albums || [];
  const topTracks = data.topTracks || [];
  const genres = data.genres?.slice(0, 3).join(" · ");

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
          <p className="eyebrow">Artist</p>
          <h1>{data.name}</h1>
          {genres ? <p>{genres}</p> : null}
          {data.uri ? (
            <button
              type="button"
              className="primaryAction"
              onClick={() => onPlay("/api/player/play", { contextUri: data.uri }, "PUT")}
            >
              <Play size={14} /> Play artist
            </button>
          ) : null}
        </div>
      </div>

      {albums.length ? (
        <div className="detailSection">
          <h2 className="detailSectionHeader">Albums & singles</h2>
          <div className="rail" data-scroll="x">
            {albums.map((album) => (
              <MediaTile
                key={album.id}
                item={album}
                onPlay={onPlay}
                onDetail={onDetail}
              />
            ))}
          </div>
        </div>
      ) : null}

      {topTracks.length ? (
        <div className="detailSection">
          <h2 className="detailSectionHeader">Popular</h2>
          <DetailTrackList
            tracks={topTracks}
            showArt={false}
            onSelectTrack={(track) => onPlay("/api/player/play", { uri: track.uri }, "PUT")}
            onQueueTrack={onQueueTrack}
          />
        </div>
      ) : null}
    </section>
  );
}
