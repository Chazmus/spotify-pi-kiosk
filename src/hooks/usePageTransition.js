import { useLayoutEffect, useRef, useState } from "react";

export function usePageTransition(view) {
  const prevViewRef = useRef(view);
  const [transition, setTransition] = useState("fade");

  useLayoutEffect(() => {
    const prev = prevViewRef.current;
    if (prev !== view) {
      setTransition(pageTransitionName(prev, view));
      prevViewRef.current = view;
    }
  }, [view]);

  return transition;
}

function pageTransitionName(from, to) {
  if (to === "detail") return "from-right";
  if (from === "detail") return "from-left";
  if (from === "library" && to === "playlists") return "from-right";
  if (from === "playlists" && to === "library") return "from-left";
  if (to === "now") return "from-bottom";
  if (from === "now") return "from-top";
  return "fade";
}
