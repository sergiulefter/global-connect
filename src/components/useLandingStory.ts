import { startTransition, use, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { STAGES, STEPS, waveCount } from "./landing-story";

type Panels = typeof import("./LandingPanels");
type AnimatedStage = (typeof STEPS)[number];
const DURATION = { ask: 5.4, engine: 2.4, why: 3.4, pitch: 4.6, approve: 4.4 };

// Stop the clock after the last cue. Rows and Proposal decisions only need discrete changes.
export function stageProgress(stage: AnimatedStage, time: number, last = 0) {
  switch (stage) {
    case "engine": return time > 0.4 ? 1 : Math.ceil(time * 10) / 10;
    case "approve":
      if (time >= 0.6) return 1;
      if (time >= 0.5) return 0.5;
      if (time >= 0.3) return 0.3;
      return Math.min(time, 0.26);
    case "ask":
      if (last >= 0.32 && time < 0.84 && waveCount(time) === waveCount(last)) return last;
      return time >= 0.97 ? 1 : time;
    case "why": return time < 0.2 ? 0 : time >= 0.6 ? 1 : time;
    case "pitch": return time < 0.4 ? 0 : time;
  }
}

/**
 * One gesture moves one stage, however long the gesture is: a wheel or
 * trackpad scroll, a swipe, an arrow key, Page Up/Down or Space. The page
 * itself does not scroll. A wheel gesture starts after a quiet moment, on a
 * change of direction, or when a new swipe lands on the fading inertia of
 * the last one. Trackpad deltas jump from event to event, so that last case
 * reads their average over the last 100 ms: a new swipe lifts it well above
 * the lowest point it fell to. Every other event belongs to the gesture
 * already counted. A stage reached going down plays on its own timeline;
 * going up, it is shown finished.
 */
const STEP_PAUSE = 650;
const GESTURE_GAP = 220;
/** After a step, the swipe's own build-up is not a trough to rise from. */
const ATTACK = 300;

export function useStory() {
  const [play, setPlay] = useState<{ index: number; local: number; panels: Promise<Panels> | null }>({
    index: 0, local: 1, panels: null,
  });
  const { index, panels } = play;
  const stage = STAGES[index];
  // Track the requested section even when another gesture arrives mid-download.
  const requested = useRef(0);
  const loading = useRef<Promise<Panels> | null>(null);
  const navigate = useCallback((target: number | ((index: number) => number)) => {
    const previous = requested.current;
    const next = typeof target === "number" ? target : target(previous);
    if (previous === next) return;
    requested.current = next;
    const local = next > previous ? 0 : 1;
    // Only the first download can suspend. Subsequent gestures must take
    // priority over the outgoing section's animation clock.
    if (panels) {
      setPlay({ index: next, local, panels });
    } else {
      const pending = loading.current ??= import("./LandingPanels");
      startTransition(() => setPlay({ index: next, local, panels: pending }));
    }
  }, [panels]);
  // Keep the gesture history intact when the panels finish loading.
  const move = useEffectEvent((dir: number) => {
    navigate((index) => Math.max(0, Math.min(STAGES.length - 1, index + dir)));
  });
  const sections = panels && use(panels);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    let lastStep = -Infinity, lastWheel = -Infinity, lastDir = 0, trough = Infinity, touchY: number | null = null;
    let recent: { at: number; size: number }[] = [];
    const step = (dir: 1 | -1, now: number) => {
      if (now - lastStep < STEP_PAUSE) return false;
      lastStep = now;
      trough = Infinity;
      move(dir);
      return true;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      const size = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1);
      if (size < 1) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const quiet = now - lastWheel > GESTURE_GAP;
      if (quiet) recent = [];
      recent = recent.filter((r) => now - r.at < 100);
      recent.push({ at: now, size });
      const smooth = recent.reduce((sum, r) => sum + r.size, 0) / recent.length;
      // Only a clear change of direction counts; tiny reversed deltas are noise.
      const turned = dir !== lastDir && size >= 4;
      const rose = now - lastStep > STEP_PAUSE && trough < Infinity && smooth > Math.max(trough * 3, trough + 25);
      lastWheel = now;
      if (size >= 4) lastDir = dir;
      if ((quiet || turned || rose) && step(dir, now)) return;
      if (now - lastStep > ATTACK) trough = Math.min(trough, smooth);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,button,a,[role=radio]")) return;
      const dir = ["ArrowDown", "PageDown", " "].includes(e.key) ? 1 : ["ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      step(dir, performance.now());
    };
    const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY; };
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return;
      const dy = touchY - e.changedTouches[0].clientY;
      touchY = null;
      if (Math.abs(dy) > 40) step(dy > 0 ? 1 : -1, performance.now());
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  const playing = !reduce && play.local < 1;
  useEffect(() => {
    if (!playing || stage === "hero" || stage === "examples" || stage === "close") return;
    const start = performance.now();
    const duration = DURATION[stage] * 1000;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const time = Math.min(1, Math.max(0, (now - start) / duration));
      const local = stageProgress(stage, time, last);
      if (local !== last) {
        last = local;
        setPlay((p) => p.index === index ? { ...p, local } : p);
      }
      if (local < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, stage, playing]);

  return { index, stage, sections, local: reduce ? 1 : play.local, goTo: navigate };
}
