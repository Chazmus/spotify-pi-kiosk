import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { Overlay } from "../../components/Overlay.jsx";
import {
  applyVirtualKey,
  usePrefersVirtualKeyboard,
  VirtualKeyboard
} from "../../virtualKeyboard.jsx";
import "./SearchOverlay.css";

export function SearchOverlay({
  query,
  setQuery,
  onSubmit,
  onClose,
  virtualKeyboardEnabled = true
}) {
  const inputRef = useRef(null);
  const blockOsKeyboard = usePrefersVirtualKeyboard();
  const showVirtualKeyboard = virtualKeyboardEnabled && blockOsKeyboard;
  const scrollSnapshotRef = useRef(null);

  useLayoutEffect(() => {
    const libraryScroll = document.querySelector(".libraryScroll");
    scrollSnapshotRef.current = {
      windowX: window.scrollX,
      windowY: window.scrollY,
      libraryScrollTop: libraryScroll?.scrollTop ?? 0
    };
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    return () => {
      const snapshot = scrollSnapshotRef.current;
      if (!snapshot) return;
      window.scrollTo(snapshot.windowX, snapshot.windowY);
      if (libraryScroll) libraryScroll.scrollTop = snapshot.libraryScrollTop;
    };
  }, []);

  useEffect(() => {
    if (showVirtualKeyboard) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [showVirtualKeyboard]);

  const handleVirtualKey = useCallback(
    (key, options) => {
      setQuery((current) => applyVirtualKey(current, key, options));
    },
    [setQuery]
  );

  const submitFromKeyboard = useCallback(() => {
    onSubmit();
  }, [onSubmit]);

  return (
    <Overlay
      open
      as="form"
      layer="overlay"
      align={showVirtualKeyboard ? "bottom" : "top"}
      label="Search Spotify"
      backdropLabel="Close search"
      className={`searchOverlay ${showVirtualKeyboard ? "" : "is-native-keyboard"}`}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="searchSheet">
        <div className="searchSheetHeader">
          <div className="searchField">
            <Search size={18} strokeWidth={1.5} aria-hidden />
            <input
              ref={inputRef}
              value={query}
              readOnly={showVirtualKeyboard}
              inputMode="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Search Spotify"
              onChange={(event) => {
                if (!showVirtualKeyboard) setQuery(event.target.value);
              }}
              onFocus={(event) => {
                if (showVirtualKeyboard) event.target.blur();
              }}
              placeholder="Search Spotify"
            />
          </div>
          {!showVirtualKeyboard ? (
            <button
              type="submit"
              className="searchSubmit"
              disabled={!query.trim()}
            >
              Search
            </button>
          ) : null}
          <IconButton
            variant="glyph"
            className="searchClose"
            onClick={onClose}
            title="Close"
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.5} />
          </IconButton>
        </div>
        {showVirtualKeyboard ? (
          <VirtualKeyboard onKey={handleVirtualKey} onSearch={submitFromKeyboard} />
        ) : null}
      </div>
    </Overlay>
  );
}
