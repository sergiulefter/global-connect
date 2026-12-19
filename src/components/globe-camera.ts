import { clamp, initialCamera, projection, type Marker } from "./globe-map";
import type { loadPortraits } from "./globe-portraits";
import { createShell } from "./globe-surface";
import { draw, type Frame } from "./globe-draw";
import { createZoom, pinchDistance, wheelDistance } from "./globe-zoom";
import type { Hit } from "./globe-ranks";
import { globeViewport } from "./globe-viewport";
import { createVisibility } from "./globe-visibility";

export type GlobeState = Omit<Frame, "hover" | "font" | "dots" | "progress"> & {
  reduced: boolean; paused: boolean; turning?: boolean; centerX?: number; onResetView?: () => void;
  onHover: (id: string | null) => void; onPin: (id: string) => void;
  onOpen: (id: string) => void; onSelect: (id: string) => void;
};

const ROTATION_INTERVAL = 1000 / 60;

export function attachCamera(
  canvas: HTMLCanvasElement, read: () => GlobeState, getPortraits: () => ReturnType<typeof loadPortraits> | null,
) {
  const ctx = canvas.getContext("2d")!;
  const shell = createShell();
  let continuous = false, firstPaint = true, nextRotation = 0;
  const visibility = createVisibility();
  const style = getComputedStyle(canvas);
  const font = `500 ${style.fontSize} ${style.fontFamily}`;
  const camera = initialCamera();
  const zooming = createZoom(camera);
  let answer = read().answer, start = 0;
  let width = 0, height = 0, raf = 0, last = 0, vx = 0, vy = 0;
  const viewport = globeViewport(canvas, ctx, update);
  let hits: Hit[] = [];
  let hover: Hit | undefined;
  let pressed: Hit | undefined;
  let animating = false, dragged = false, touched = false, downX = 0, downY = 0;
  let pendingDive: { depth: number; ids: string[]; force: boolean } | null = null;
  const pointers = new Map<number, PointerEvent>();
  const controller = new AbortController();
  const options = { signal: controller.signal };

  function update() {
    if (!raf) raf = requestAnimationFrame(paint);
  }
  function turn(dx: number, dy: number) {
    camera.yaw += dx;
    camera.pitch = clamp(camera.pitch - dy, -Math.PI / 2, Math.PI / 2);
    update();
  }
  function paint(now: number) {
    raf = 0;
    const state = read();
    const portraits = getPortraits();
    if (!portraits) return;
    // Keep automatic rotation at 60 FPS on high-refresh screens.
    // Carry fractional frames forward without catching up after a pause.
    const autoRotate = !state.reduced && !state.paused && camera.zoom === 1 && !pointers.size && !animating &&
      Math.abs(vx) + Math.abs(vy) <= 0.01 && (state.decorative || (!!state.turning && !touched));
    if ((state.landing && !state.paused && !state.reduced) || autoRotate) {
      if (now + 0.5 < nextRotation) return update();
      if (now - nextRotation > ROTATION_INTERVAL) nextRotation = now;
      nextRotation += ROTATION_INTERVAL;
    }
    if (portraits.advance(now, state.reduced)) update();
    const elapsed = now - last;
    const dt = clamp(elapsed / 1000, 0, 0.05);
    last = now;
    ({ width, height } = viewport.frame(state.hero, state.reduced, dt));
    if (!width || !height) return;
    if (pendingDive) {
      const next = pendingDive;
      pendingDive = null;
      diveTo(next.depth, next.ids, { force: next.force });
    }
    animating = zooming.advance(animating ? Math.min(0.1, elapsed / 1000) : 1 / 60, state.reduced);
    if (animating) update();
    if (!animating && !state.reduced && !pointers.size) {
      if (Math.abs(vx) + Math.abs(vy) > 0.01) {
        turn(vx * dt, vy * dt);
        vx *= Math.exp(-7 * dt);
        vy *= Math.exp(-7 * dt);
      } else if ((state.decorative || (state.turning && !touched)) && !state.paused && camera.zoom === 1) turn(dt * 0.038, 0);
    }
    const view = projection(width, height, camera, state.hero, state.centerX);
    if (answer !== state.answer) {
      answer = state.answer;
      start = now;
      preview();
      vx = vy = 0;
    }
    const progress = state.reduced || !answer || !start ? 1 : 1 - Math.pow(1 - Math.min(1, (now - start) / 660), 3);
    if (progress < 1) update();
    visibility.begin(dt, state.reduced);
    const dots = shell(width, continuous ? elapsed : 0);
    // Only the visible first batch competes with the rest of the landing page.
    const request = firstPaint && state.landing
      ? (marker: Marker, large: boolean) => portraits.request(marker, large, true)
      : portraits.request;
    hits = draw(ctx, view, { ...state, font, dots, progress, hover: hover?.marker?.id }, visibility, request);
    firstPaint = false;
    if (visibility.finish()) update();
    continuous = !!raf;
  }
  function pick(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const contains = (h: Hit) => h.round
      ? Math.hypot(x - h.x - h.w / 2, y - h.y - h.h / 2) <= h.w / 2
      : x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h;
    // A longer hover label can shift into a different free space.
    if (hover?.marker && contains(hover) && hits.some((h) => h.marker?.id === hover?.marker?.id)) return hover;
    return hits.findLast(contains);
  }
  function preview(hit?: Hit) {
    canvas.style.cursor = hit ? "pointer" : "grab";
    if (hover?.rank !== hit?.rank) read().onHover(hit?.rank ?? null);
    if (hover?.marker?.id !== hit?.marker?.id) update();
    hover = hit;
  }
  function reset(scope: "all" | "zoom" = "all") {
    zooming.reset(scope);
    if (scope === "all") {
      touched = false;
      pendingDive = null;
    }
    vx = vy = 0;
    preview();
    update();
  }
  function resetView() {
    reset();
    read().onResetView?.();
  }
  function pan(dx: number, dy: number) {
    const state = read();
    const view = projection(width, height, camera, state.hero, state.centerX);
    zooming.pan(dx, dy, view.radius / camera.zoom);
    vx = vy = 0;
    update();
  }
  function zoom(distance: number, x = width * (read().centerX ?? 0.5), y = height / 2, fromUser = true) {
    if (fromUser) {
      touched = true;
      pendingDive = null;
    }
    preview();
    const state = read();
    zooming.travel(distance, x, y, width, height, state.hero, state.centerX);
    vx = vy = 0;
    update();
  }
  /**
   * Go up to `depth` times closer, from the unzoomed view. With `ids`, the
   * camera centres their markers and stops closer only while they all fit.
   */
  function diveTo(depth: number, ids: string[] = [], { force = true }: { force?: boolean } = {}) {
    if (!force && (animating || pointers.size > 0)) return;
    if (!width || !height) {
      pendingDive = { depth, ids, force };
      update();
      return;
    }
    reset("zoom");
    const state = read();
    const centerX = state.centerX ?? 0.5;
    const view = projection(width, height, { ...camera, zoom: 1, x: 0, y: 0 }, state.hero, centerX);
    const points = state.map.markers.filter((m) => ids.includes(m.id)).map((m) => view.project(m));
    if (!points.length) return zoom(Math.log(depth), width * centerX, height / 2, false);
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const spread = Math.max(1, ...points.map((p) => Math.hypot(p.x - x, p.y - y)));
    const fit = clamp((0.42 * Math.min(width, height)) / spread, 1.4, depth);
    zooming.travel(Math.log(fit), x, y, width, height, state.hero, centerX);
    zooming.pan(width * centerX - x, height / 2 - y, view.radius);
    update();
  }
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(wheelDistance(e.deltaY, e.deltaMode, e.ctrlKey), e.offsetX, e.offsetY);
  }, { ...options, passive: false });
  canvas.addEventListener("pointerleave", () => preview(), options);
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    touched = true;
    pendingDive = null;
    // Blurring the Composer resizes the Globe before the pointer comes up.
    if (read().hero) pressed = pick(e);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    downX = e.clientX;
    downY = e.clientY;
    dragged = pointers.size > 1;
    vx = vy = 0;
  }, options);
  canvas.addEventListener("pointermove", (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return preview(pick(e));
    if (!dragged && Math.hypot(e.clientX - downX, e.clientY - downY) < 4) return;
    pointers.set(e.pointerId, e);
    dragged = true;
    preview();
    canvas.style.cursor = "grabbing";
    const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
    if (other) {
      const distance = (p: PointerEvent) => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      return zoom(pinchDistance(distance(e) / distance(old)), (e.offsetX + other.offsetX) / 2, (e.offsetY + other.offsetY) / 2);
    }
    if (e.shiftKey && zooming.target.zoom > 1) return pan(e.clientX - old.clientX, e.clientY - old.clientY);
    const dx = (e.clientX - old.clientX) * 0.006 / camera.zoom;
    const dy = (e.clientY - old.clientY) * 0.006 / camera.zoom;
    const dt = Math.max(16, e.timeStamp - old.timeStamp) / 1000;
    vx = clamp(dx / dt, -4, 4);
    vy = clamp(dy / dt, -4, 4);
    turn(dx, dy);
  }, options);
  canvas.addEventListener("pointercancel", (e) => { pointers.delete(e.pointerId); vx = vy = 0; }, options);
  canvas.addEventListener("pointerup", (e) => {
    const old = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!old) return;
    if (e.timeStamp - old.timeStamp > 80) vx = vy = 0;
    canvas.style.cursor = "grab";
    update();
    if (dragged) return;
    const hit = read().hero ? pressed : pick(e);
    if (hit?.rank) read().onPin(hit.rank);
    else if (hit?.marker) {
      read().onSelect(`${hit.marker.kind}:${hit.marker.id}`);
      preview();
    }
  }, options);
  canvas.addEventListener("dblclick", (e) => {
    const hit = pick(e);
    if (hit?.rank) read().onOpen(hit.rank);
    else if (!hit) resetView();
  }, options);
  window.addEventListener("keydown", (e) => {
    if (!read().decorative && e.key === "0" && !(e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable],[role=dialog]")) resetView();
  }, options);
  canvas.addEventListener("keydown", (e) => {
    if (!e.key.startsWith("Arrow")) return;
    touched = true;
    pendingDive = null;
    e.preventDefault();
    e.stopPropagation();
    preview();
    const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
    const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
    if (e.shiftKey && zooming.target.zoom > 1) pan(dx * 48, dy * 48);
    else turn(dx * 0.18, dy * 0.18);
  }, options);
  document.fonts.ready.then(() => {
    if (controller.signal.aborted) return;
    visibility.names.resetMeasurements();
    update();
  });
  return { zoom, diveTo, reset, resetView, update, destroy() {
    controller.abort();
    viewport.destroy();
    cancelAnimationFrame(raf);
  } };
}
