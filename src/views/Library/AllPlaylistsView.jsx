import { ChevronLeft } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { MediaTile } from "./MediaTile.jsx";
import "./AllPlaylistsView.css";

export function AllPlaylistsView({ items, loading, onBack, onPlay, onDetail }) {
  return (
    <section className="playlistsView">
      <div className="playlistsScroll">
        <div className="playlistsHeader">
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
          <div>
            <h1>Your Playlists</h1>
            <p>
              {loading
                ? "Loading playlists…"
                : `${items.length} playlists · sorted by recently played`}
            </p>
          </div>
        </div>
        <div className="playlistsGrid">
          {items.map((item, index) => (
            <MediaTile
              key={`all-playlist-${item.id || item.uri || index}`}
              item={item}
              onPlay={onPlay}
              onDetail={onDetail}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
