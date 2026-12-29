import { ChevronRight } from "lucide-react";
import { MediaTile } from "./MediaTile.jsx";
import "./MediaSection.css";

export function MediaSection({ section, onPlay, onDetail }) {
  const isWide = section.layout === "wide";
  return (
    <div className={`section ${isWide ? "wideSection" : ""}`}>
      <div className="sectionHeader">
        {section.onHeaderClick ? (
          <button
            type="button"
            className="sectionHeaderBtn"
            onClick={section.onHeaderClick}
          >
            <h2>{section.title}</h2>
            <span className="sectionSeeAll" aria-hidden>
              <ChevronRight size={14} strokeWidth={2} />
            </span>
          </button>
        ) : (
          <h2>{section.title}</h2>
        )}
      </div>
      <div className={`rail ${isWide ? "wideRail" : ""}`} data-scroll="x">
        {section.items.map((item, index) => (
          <MediaTile
            key={`${section.title}-${item.id || item.uri || item.played_at || index}`}
            item={item}
            compact={isWide}
            onPlay={onPlay}
            onDetail={onDetail}
          />
        ))}
      </div>
    </div>
  );
}
