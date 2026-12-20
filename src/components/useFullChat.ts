import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { SPRING } from "./Panel";

/**
 * Progress between the two Ask layouts (design-system.md, "Space, shape,
 * motion"): 0 beside the Globe, 1 full screen. The column, the detail and the
 * Globe all follow this value; the cards follow the same spring (CardFlow).
 * The stored choice applies at once on entry.
 */
export function useFullChat(full: boolean, ready: boolean) {
  const progress = useMotionValue(0);
  const reduce = useReducedMotion();
  const entered = useRef(false);

  useLayoutEffect(() => {
    const target = full ? 1 : 0;
    const moving = entered.current;
    entered.current = ready;
    if (!moving || reduce) return progress.jump(target);
    if (progress.get() === target && !progress.isAnimating()) return;
    animate(progress, target, SPRING);
  }, [full, ready, reduce, progress]);

  useEffect(() => () => progress.stop(), [progress]);
  return progress;
}
