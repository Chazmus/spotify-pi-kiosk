import { X } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { Overlay } from "../../components/Overlay.jsx";
import { TrackRow } from "../../components/TrackRow.jsx";
import { artists, largestImage } from "../../lib/format.js";
import "./QueueDrawer.css";

export function QueueDrawer({ open, items, onClose, onPlayTrack }) {
  return (
    <Overlay
      open={open}
      keepMounted
      layer="overlay"
      align="drawer"
      label="Up next"
      backdropLabel="Close queue"
      className="queueOverlay"
      onClose={onClose}
    >
      <aside className="queueDrawer" aria-label="Up next">
        <div className="queueDrawerHeader">
          <div>
            <p className="queueDrawerEyebrow">Queue</p>
            <h2>Up next</h2>
          </div>
          <IconButton
            variant="glass"
            size="sm"
            round
            onClick={onClose}
            title="Close"
            aria-label="Close"
          >
            <X size={18} />
          </IconButton>
        </div>
        <div className="queueDrawerList">
          {!items.length ? (
            <p className="queueDrawerEmpty">Nothing queued</p>
          ) : null}
          {items.map((track, index) => {
            const art = largestImage(track.album?.images || track.images || []);
            return (
              <TrackRow
                key={`${track.id || track.uri}-${index}`}
                index={index + 1}
                artUrl={art?.url || ""}
                showArt
                artSize="md"
                title={track.name}
                subtitle={artists(track)}
                requester={track.requestedBy || ""}
                onSelect={() => onPlayTrack(track)}
                selectTitle={`Play ${track.name}`}
              />
            );
          })}
        </div>
      </aside>
    </Overlay>
  );
}
