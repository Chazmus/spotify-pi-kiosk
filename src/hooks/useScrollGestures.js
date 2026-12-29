import { useEffect } from "react";

const SCROLL_GESTURE_LOCK_PX = 10;
const SCROLL_AXIS_DOMINANCE = 1.2;
const VERTICAL_SCROLL_SELECTOR = ".libraryScroll, .detail, .queueDrawerList";

export function useScrollGestures() {
  useEffect(() => {
    let gesture = null;
    let suppressClickUntil = 0;

    const findVerticalScroller = (target) => target.closest(VERTICAL_SCROLL_SELECTOR);
    const findHorizontalScroller = (target) => target.closest('[data-scroll="x"]');

    const releaseGesture = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (gesture.captured && gesture.activeScroller) {
        try {
          gesture.activeScroller.releasePointerCapture(event.pointerId);
        } catch (_error) {
        }
      }
      gesture = null;
    };

    const onPointerDown = (event) => {
      if (event.button > 0) return;
      const verticalScroller = findVerticalScroller(event.target);
      if (!verticalScroller) return;
      const horizontalScroller = findHorizontalScroller(event.target);
      gesture = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        verticalScroller,
        horizontalScroller,
        verticalTop: verticalScroller.scrollTop,
        horizontalLeft: horizontalScroller?.scrollLeft ?? 0,
        mode: null,
        activeScroller: null,
        captured: false,
        moved: false
      };
    };

    const onPointerMove = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;

      if (!gesture.mode) {
        if (Math.hypot(dx, dy) < SCROLL_GESTURE_LOCK_PX) return;
        if (Math.abs(dy) >= Math.abs(dx) * SCROLL_AXIS_DOMINANCE) {
          gesture.mode = "vertical";
          gesture.activeScroller = gesture.verticalScroller;
        } else if (gesture.horizontalScroller && Math.abs(dx) >= Math.abs(dy) * SCROLL_AXIS_DOMINANCE) {
          gesture.mode = "horizontal";
          gesture.activeScroller = gesture.horizontalScroller;
        } else {
          return;
        }
        try {
          gesture.activeScroller.setPointerCapture(event.pointerId);
          gesture.captured = true;
        } catch (_error) {
        }
      }

      gesture.moved = true;
      if (gesture.mode === "vertical") {
        gesture.verticalScroller.scrollTop = gesture.verticalTop - dy;
        event.preventDefault();
        return;
      }
      if (gesture.mode === "horizontal") {
        gesture.horizontalScroller.scrollLeft = gesture.horizontalLeft - dx;
        event.preventDefault();
      }
    };

    const finish = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (gesture.moved) suppressClickUntil = Date.now() + 120;
      releaseGesture(event);
    };

    const onClick = (event) => {
      if (Date.now() > suppressClickUntil) return;
      if (event.target.closest(".tile, .uiTrackRow, button, a")) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const onWheel = (event) => {
      const horizontalScroller = findHorizontalScroller(event.target);
      if (!horizontalScroller) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        horizontalScroller.scrollLeft += event.deltaX;
        event.preventDefault();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointermove", onPointerMove, { passive: false });
    document.addEventListener("pointercancel", finish);
    document.addEventListener("pointerup", finish);
    document.addEventListener("click", onClick, true);
    document.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointercancel", finish);
      document.removeEventListener("pointerup", finish);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("wheel", onWheel, true);
    };
  }, []);
}
