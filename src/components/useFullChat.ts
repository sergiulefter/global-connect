import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { SPRING } from "./Panel";

/**
 * Progress between the two Ask layouts (design-system.md, "Space, shape,
 * motion"): 0 beside the Globe, 1 full screen. The column and the Globe both
 * follow this value. The stored choice applies at once on entry.
 */
export function useFullChat(full: boolean, ready: boolean, list: RefObject<HTMLElement | null>) {
  const progress = useMotionValue(0);
  const reduce = useReducedMotion();
  const entered = useRef(false);
  const release = useRef(() => {});

  useLayoutEffect(() => {
    const target = full ? 1 : 0;
    const moving = entered.current;
    entered.current = ready;
    if (!moving) return progress.jump(target);
    if (progress.get() === target && !progress.isAnimating()) return;
    release.current();
    if (list.current) release.current = holdFirstVisible(list.current);
    if (reduce) progress.jump(target);
    else animate(progress, target, SPRING);
  }, [full, ready, reduce, progress, list]);

  useEffect(() => () => {
    progress.stop();
    release.current();
  }, [progress]);
  return progress;
}

/** Text above the fold rewraps with the width. Keep the first visible item where it is. */
function holdFirstVisible(list: HTMLElement) {
  const offset = (item: Element) => item.getBoundingClientRect().top - list.getBoundingClientRect().top;
  const item = [...list.querySelectorAll("li, h1, h2, p")].find((el) => el.getClientRects().length && offset(el) >= 0);
  if (!item) return () => {};
  const start = offset(item);
  const controller = new AbortController();
  // Runs after layout and before paint, so no frame shows the shifted text.
  const observer = new ResizeObserver(() => {
    if (item.isConnected) list.scrollTop += offset(item) - start;
  });
  const stop = () => {
    clearTimeout(timer);
    controller.abort();
    observer.disconnect();
    list.style.removeProperty("overflow-anchor");
  };
  // The panel spring has settled well within this time.
  const timer = setTimeout(stop, 1200);
  list.style.setProperty("overflow-anchor", "none");
  observer.observe(list);
  for (const event of ["wheel", "touchmove", "pointerdown", "keydown"]) {
    list.addEventListener(event, stop, { signal: controller.signal, passive: true });
  }
  return stop;
}
