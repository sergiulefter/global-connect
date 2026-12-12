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
 */
export function globeViewport(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, update: () => void) {
  const box = canvas.parentElement!;
  const stage = canvas.closest("main") ?? box;
  const advance = createGlobeHeight();
  let pending = true, exploring = false;
  let width = 0, target = 0, height = 0;
  const observer = new ResizeObserver(() => {
    pending = true;
    update();
  });
  observer.observe(box);
  observer.observe(stage);

  function measure(hero: boolean) {
    pending = false;
    exploring = hero;
    width = box.clientWidth;
    target = box.clientHeight;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width * ratio);
    const h = Math.round((hero ? stage.clientHeight : target) * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!hero) canvas.style.removeProperty("height");
  }

  return {
    frame(hero: boolean, reduced: boolean, dt: number) {
      const changed = hero !== exploring;
      if (pending || changed) measure(hero);
      const next = advance(target, dt, reduced || !hero || changed);
      if (hero && (changed || height !== next)) canvas.style.height = next + "px";
      height = next;
      if (height !== target) update();
      return { width, height };
    },
    destroy: () => observer.disconnect(),
  };
}
