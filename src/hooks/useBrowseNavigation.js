import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { demoDetail, demoHome } from "../lib/demoData.js";

const HOME_STALE_MS = 120000;

function addSection(sections, title, items = [], options = {}) {
  const cleaned = items?.filter(Boolean) || [];
  if (cleaned.length) sections.push({ title, items: cleaned, ...options });
}

function buildSections(home, searchResults, { onOpenAllPlaylists } = {}) {
  const sections = [];
  if (searchResults) {
    addSection(sections, "Tracks", searchResults.tracks?.items);
    addSection(sections, "Albums", searchResults.albums?.items);
    addSection(sections, "Artists", searchResults.artists?.items);
    addSection(sections, "Playlists", searchResults.playlists?.items?.filter(Boolean));
    return sections;
  }
  addSection(sections, "Your Playlists", home?.playlists?.items, {
    onHeaderClick: onOpenAllPlaylists,
    total: home?.playlists?.total
  });
  addSection(sections, "Recently Played", home?.recent?.items);
  addSection(sections, "Top Tracks", home?.topTracks?.items);
  addSection(sections, "Top Artists", home?.topArtists?.items);
  return sections;
}

export function useBrowseNavigation({
  isDemo,
  authenticated,
  view,
  setView,
  onInteract,
  onError,
  onClearError
}) {
  const [query, setQuery] = useState("");
  const [home, setHome] = useState(null);
  const [allPlaylists, setAllPlaylists] = useState(null);
  const [searchResults, setSearchResults] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailStack, setDetailStack] = useState([]);
  const [detailReturnView, setDetailReturnView] = useState("library");
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const lastHomeLoadRef = useRef(0);

  const resetHomeStale = useCallback(() => {
    lastHomeLoadRef.current = 0;
  }, []);

  const loadHome = useCallback(async ({ force = false } = {}) => {
    if (!authenticated || isDemo) return;
    if (home && !force && Date.now() - lastHomeLoadRef.current < HOME_STALE_MS) return;
    if (!home) setLoading(true);
    try {
      const nextHome = await api("/api/browse/home");
      setHome(nextHome);
      lastHomeLoadRef.current = Date.now();
      onClearError();
    } catch (apiError) {
      if (!home) onError(apiError.message);
    } finally {
      if (!home) setLoading(false);
    }
  }, [authenticated, home, isDemo, onClearError, onError]);

  useEffect(() => {
    if (!isDemo) return;
    setHome(demoHome());
  }, [isDemo]);

  useEffect(() => {
    if (view === "library") loadHome();
  }, [loadHome, view]);

  const goHome = useCallback(() => {
    onInteract();
    setView("library");
    setSearchOpen(false);
    setDetail(null);
    setDetailStack([]);
    setDetailReturnView("library");
    setSearchResults(null);
    setQuery("");
    loadHome();
  }, [loadHome, onInteract, setView]);

  const backFromDetail = useCallback(() => {
    onInteract();
    if (detailStack.length) {
      const stack = [...detailStack];
      const previous = stack.pop();
      setDetailStack(stack);
      setDetail(previous);
      return;
    }
    const target = detailReturnView || "library";
    setView(target);
    setDetail(null);
    if (target === "library") loadHome();
  }, [detailReturnView, detailStack, loadHome, onInteract, setView]);

  const openAllPlaylists = useCallback(async () => {
    onInteract();
    setSearchOpen(false);
    setDetail(null);
    setDetailStack([]);
    setView("playlists");
    if (isDemo) {
      setAllPlaylists(demoHome().playlists.items);
      return;
    }
    if (!authenticated) return;
    if (!allPlaylists) setLoading(true);
    try {
      const data = await api("/api/browse/playlists");
      setAllPlaylists(data?.items || []);
      onClearError();
    } catch (apiError) {
      onError(apiError.message);
    } finally {
      if (!allPlaylists) setLoading(false);
    }
  }, [allPlaylists, authenticated, isDemo, onClearError, onError, onInteract, setView]);

  const openSearch = useCallback(() => {
    onInteract();
    setView("library");
    setSearchOpen(true);
    loadHome();
  }, [loadHome, onInteract, setView]);

  const runSearch = useCallback(async (event) => {
    event?.preventDefault();
    onInteract();
    const nextQuery = query.trim();
    if (!nextQuery) {
      setSearchResults(null);
      setView("library");
      setSearchOpen(false);
      return;
    }
    setLoading(true);
    setDetail(null);
    try {
      setSearchResults(await api(`/api/search?q=${encodeURIComponent(nextQuery)}`));
      setView("library");
      setSearchOpen(false);
      onClearError();
    } catch (apiError) {
      onError(apiError.message);
    } finally {
      setLoading(false);
    }
  }, [onClearError, onError, onInteract, query, setView]);

  const openDetail = useCallback(async (kind, id, options = {}) => {
    onInteract();
    setLoading(true);
    try {
      const data = isDemo ? demoDetail(kind, id) : await api(`/api/${kind}/${id}`);
      if (options.push && detail) {
        setDetailStack((stack) => [...stack, detail]);
      } else if (!options.push) {
        setDetailStack([]);
        setDetailReturnView(options.returnView || "library");
      }
      setDetail({ kind, data });
      setView("detail");
      onClearError();
    } catch (apiError) {
      onError(apiError.message);
    } finally {
      setLoading(false);
    }
  }, [detail, isDemo, onClearError, onError, onInteract, setView]);

  const sections = useMemo(
    () => buildSections(home, searchResults, { onOpenAllPlaylists: openAllPlaylists }),
    [home, openAllPlaylists, searchResults]
  );

  return {
    query,
    setQuery,
    home,
    setHome,
    allPlaylists,
    searchResults,
    detail,
    searchOpen,
    setSearchOpen,
    loading,
    sections,
    resetHomeStale,
    goHome,
    backFromDetail,
    openAllPlaylists,
    openSearch,
    runSearch,
    openDetail
  };
}
