import { Disc3, Home, ListMusic, QrCode, Search } from "lucide-react";
import { IconButton } from "./IconButton.jsx";
import "./SideControls.css";

export function SideControls({
  hasPlayback,
  searchActive,
  searchOpen,
  guestEnabled,
  guestQrOpen,
  onHome,
  onSearch,
  onOpenGuestQr,
  onNow
}) {
  return (
    <nav className="sideRail" aria-label="Library controls">
      <IconButton
        variant="rail"
        size="rail"
        active={searchActive}
        className="railPrimary"
        onClick={onHome}
        title={searchActive ? "Home" : "Library"}
        aria-label={searchActive ? "Home" : "Library"}
      >
        {searchActive ? <Home size={20} /> : <ListMusic size={20} />}
      </IconButton>
      <IconButton
        variant="rail"
        size="rail"
        active={searchOpen}
        onClick={onSearch}
        title="Search"
        aria-label="Search"
      >
        <Search size={18} />
      </IconButton>
      {guestEnabled ? (
        <IconButton
          variant="rail"
          size="rail"
          active={guestQrOpen}
          onClick={onOpenGuestQr}
          title="Guest Queue"
          aria-label="Guest Queue"
        >
          <QrCode size={18} />
        </IconButton>
      ) : null}
      {hasPlayback ? (
        <IconButton
          variant="rail"
          size="rail"
          className="nowRailButton"
          onClick={onNow}
          title="Now Playing"
          aria-label="Now Playing"
        >
          <Disc3 size={18} />
        </IconButton>
      ) : null}
    </nav>
  );
}
