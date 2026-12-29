import { Disc3, Library } from "lucide-react";
import { EmptyState } from "../../components/EmptyState.jsx";
import { MediaSection } from "./MediaSection.jsx";
import "./LibraryView.css";

export function LibraryView({ sections, searchActive, authenticated, onPlay, onDetail }) {
  return (
    <section className="libraryView">
      <div className="libraryScroll">
        {!authenticated ? (
          <EmptyState
            variant="hero"
            icon={<Disc3 size={44} />}
            eyebrow="Kitchen Jukebox"
            title="Ready to play"
            description="Log in, search, or connect from Spotify."
          />
        ) : null}
        {authenticated && !sections.length ? (
          <EmptyState
            variant="compact"
            icon={<Library size={34} />}
            eyebrow={searchActive ? "No results" : "Library"}
            title={searchActive ? "Try another search" : "Ready to play"}
          />
        ) : null}
        {sections.map((section) => (
          <MediaSection
            key={section.title}
            section={section}
            onPlay={onPlay}
            onDetail={onDetail}
          />
        ))}
      </div>
    </section>
  );
}
