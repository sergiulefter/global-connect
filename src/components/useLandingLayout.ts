import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useReducedMotion } from "motion/react";

const mobile = "(width < 1024px)";
function subscribe(change: () => void) {
  const media = window.matchMedia(mobile);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

// Measure only the intrinsic text row. Its height is independent of the
// animated Globe row, even when the chapter needs to scroll.
export function useLandingLayout() {
  const copy = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const stacked = useSyncExternalStore(subscribe, () => window.matchMedia(mobile).matches, () => false);
  useLayoutEffect(() => {
    const panel = copy.current;
    const stage = panel?.parentElement;
    if (!stacked || reduce || !panel || !stage) return;
    const observer = new ResizeObserver(([entry]) => {
      stage.style.setProperty("--copy-height", entry.borderBoxSize[0].blockSize + "px");
      stage.dataset.measured = "";
    });
    observer.observe(panel, { box: "border-box" });
    return () => {
      observer.disconnect();
      delete stage.dataset.measured;
      stage.style.removeProperty("--copy-height");
    };
  }, [stacked, reduce]);
  return { copy, stacked };
}
