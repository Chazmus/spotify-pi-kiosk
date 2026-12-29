import { Disc3 } from "lucide-react";

export function GuestNowCard({ nowPlaying, statusLoading }) {
  return (
    <section className="guestCard guestNowCard" aria-label="Currently listening">
      {nowPlaying ? (
        <div className="guestNowRow">
          {nowPlaying.image
            ? <img className="guestNowArt" src={nowPlaying.image} alt="" />
            : <div className="guestNowArt guestArtFallback"><Disc3 size={22} /></div>
          }
          <div className="guestNowMeta">
            <span className="guestNowLabel">
              {nowPlaying.isPlaying ? "Now on speakers" : "Stopped on speakers"}
            </span>
            <strong>{nowPlaying.name}</strong>
            <small>{nowPlaying.artists}</small>
            {nowPlaying.requestedBy ? (
              <span className="guestRequesterBadge">
                Requested by {nowPlaying.requestedBy}
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="guestNowEmpty">
          <Disc3 size={20} />
          <span>
            {statusLoading
              ? "Loading speaker status…"
              : "Nothing playing right now — start music on the jukebox first."}
          </span>
        </div>
      )}
    </section>
  );
}
