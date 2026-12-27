import { mix } from "./globe-map";

/** Exact critically damped spring. Retargeting keeps the current velocity. */
export function createGlobeHeight() {
  let height = 0;
  let speed = 0;
  return (target: number, elapsed: number, instant: boolean) => {
    if (instant || !height || !target) {
      speed = 0;
      height = target;
      return height;
    }
    const dt = Math.min(elapsed, 0.05);
    const rate = 17;
    const decay = Math.exp(-rate * dt);
    const offset = height - target;
    const slope = speed + rate * offset;
    height = target + (offset + slope * dt) * decay;
    speed = (speed - rate * slope * dt) * decay;
    if (Math.abs(height - target) < 0.1 && Math.abs(speed) < 1) {
      speed = 0;
      height = target;
    }
    return height;
  };
}

/**
 * In Explore the dock can change height every frame. Keep a stage-sized
 * bitmap and reveal only its top portion with object-fit: cover. The same
 * height drives the projection and the canvas hit area, including mid-turn.
 *
 * Between the two Ask layouts (`recede` above 0) the canvas covers the whole
 * stage at one size and only the frame inside it moves and grows. Resizing
 * the bitmap on every frame would clear it and drop frames.
 */
export function globeViewport(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, update: () => void, landing = false) {
  const box = canvas.parentElement!;
  const stage = canvas.closest("main") ?? box;
  const advance = createGlobeHeight();
  let pending = true, exploring = false, receding = false;
  let width = 0, target = 0, height = 0, ratio = 1;
  let offset = { x: 0, y: 0 };
  const observer = new ResizeObserver(() => {
    pending = true;
    update();
  });
  observer.observe(box);
  observer.observe(stage);

  function measure(hero: boolean, wide: boolean) {
    pending = false;
    exploring = hero;
    receding = wide;
    width = box.clientWidth;
    target = box.clientHeight;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round((wide ? stage.clientWidth : width) * ratio);
    // Landing chapters change height throughout a turn. Crop the stage-sized
    // bitmap from the top instead of reallocating it each frame.
    const backingHeight = wide || hero ? stage.clientHeight : landing ? Math.max(stage.clientHeight, target) : target;
    const h = Math.round(backingHeight * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (wide) {
      const from = stage.getBoundingClientRect(), to = box.getBoundingClientRect();
      offset = { x: to.left - from.left, y: to.top - from.top };
      canvas.style.inset = `${-offset.y}px auto auto ${-offset.x}px`;
      canvas.style.width = stage.clientWidth + "px";
      canvas.style.height = stage.clientHeight + "px";
      return;
    }
    canvas.style.removeProperty("inset");
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
  }

  return {
    /** The frame of the Globe, and its place on the canvas. */
    frame(hero: boolean, reduced: boolean, dt: number, recede = 0) {
      const wide = recede > 0;
      const measured = pending || wide !== receding;
      const changed = hero !== exploring || wide !== receding;
      if (pending || changed) measure(hero, wide);
      const next = advance(target, dt, reduced || !hero || changed);
      if (hero && !wide && (measured || changed || height !== next)) canvas.style.height = next + "px";
      height = next;
      if (height !== target) update();
      if (!wide) return { width, height, x: 0, y: 0 };
      const x = mix(offset.x, 0, recede), y = mix(offset.y, 0, recede);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, stage.clientWidth, stage.clientHeight);
      ctx.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
      return { width: mix(width, stage.clientWidth, recede), height: mix(height, stage.clientHeight, recede), x, y };
    },
    /** Keep the moving Globe inside its frame. Whole pixels avoid a costly antialiased clip. */
    clip() {
      const transform = ctx.getTransform();
      const x = Math.round(transform.e), y = Math.round(transform.f);
      ctx.resetTransform();
      ctx.beginPath();
      ctx.rect(x, y, canvas.width - x, canvas.height - y);
      ctx.clip();
      ctx.setTransform(transform);
    },
    /** The frame beside the conversation, where a switch in progress will end. */
    beside: () => ({ width, height: target }),
    destroy: () => observer.disconnect(),
  };
}
