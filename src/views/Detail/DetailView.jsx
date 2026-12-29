import { ArtistDetail } from "./ArtistDetail.jsx";
import { CollectionDetail } from "./CollectionDetail.jsx";

export function DetailView({ detail, onPlay, onQueueTrack, onBack, onDetail }) {
  if (!detail) return null;
  if (detail.kind === "artists") {
    return (
      <ArtistDetail
        data={detail.data}
        onPlay={onPlay}
        onQueueTrack={onQueueTrack}
        onBack={onBack}
        onDetail={onDetail}
      />
    );
  }
  return (
    <CollectionDetail
      detail={detail}
      onPlay={onPlay}
      onQueueTrack={onQueueTrack}
      onBack={onBack}
    />
  );
}
