import { createRotationPause, rotateGlobe } from "./globe-rotation";
import { clamp, initialCamera, mix, projection, type Marker } from "./globe-map";
import type { loadPortraits } from "./globe-portraits";
import { createShell } from "./globe-surface";
import { createLandingLayer } from "./globe-layer";
import { draw, type Frame } from "./globe-draw";
import { createZoom, pinchDistance, wheelDistance } from "./globe-zoom";
import type { Hit } from "./globe-ranks";
import { globeViewport } from "./globe-viewport";
import { createVisibility } from "./globe-visibility";

export type GlobeState = Omit<Frame, "hover" | "font" | "dots" | "progress" | "emphasis" | "selector"> & {
  reduced: boolean; paused: boolean; turning?: boolean; centerX?: number; onResetView?: () => void;
  /** From 0, beside the conversation, to 1, behind it (disc.md). */
  recede?: () => number;
  onHover: (id: string | null) => void; onPin: (id: string) => void;
  onOpen: (id: string) => void; onSelect: (id: string) => void;
};

const ROTATION_INTERVAL = 1000 / 60;
const TURN_SPEED = 0.038;
const BEHIND_X = 0.65;

export function attachCamera(
  canvas: HTMLCanvasElement, read: () => GlobeState, getPortraits: () => ReturnType<typeof loadPortraits> | null,
) {
  const ctx = canvas.getContext("2d")!;
  let rankingLayer: ReturnType<typeof createLandingLayer> | undefined;
  const shell = createShell();
  let continuous = false, firstPaint = true, nextRotation = 0;
  const visibility = createVisibility();
  const style = getComputedStyle(canvas);
  const font = `500 ${style.fontSize} ${style.fontFamily}`;
  const camera = initialCamera();
  const zooming = createZoom(camera);
  const rotationPause = createRotationPause(update);
  let answer = read().answer, start = 0;
  let activeId = read().activeId, fadeStart = 0;
  let width = 0, height = 0, left = 0, top = 0, raf = 0, last = 0, vx = 0, vy = 0, spin = 0;
  const viewport = globeViewport(canvas, ctx, update, read().landing);
  let hits: Hit[] = [];
  let hover: Hit | undefined;
  let pressed: Hit | undefined;
  let animating = false, dragged = false, downX = 0, downY = 0;
  let pendingDive: { depth: number; ids: string[]; force: boolean } | null = null;
  const pointers = new Map<number, PointerEvent>();
  const controller = new AbortController();
  const options = { signal: controller.signal };

  const receded = () => read().recede?.() ?? 0;
  const centre = () => mix(read().centerX ?? 0.5, BEHIND_X, receded());

  function update() {
    if (!raf) raf = requestAnimationFrame(paint);
  }
  function turn(dx: number, dy: number) {
    rotateGlobe(camera, dx, dy);
    update();
  }
  function paint(now: number) {
    raf = 0;
    const state = read();
    const portraits = getPortraits();
    if (!portraits) return;
    // Keep automatic rotation at 60 FPS on high-refresh screens.
    // Carry fractional frames forward without catching up after a pause.
    const recede = receded();
    const switching = recede > 0 && recede < 1;
    const atRest = camera.zoom === 1 && (!animating || zooming.returning === "idle");
    const turning = !state.reduced && !state.paused && !pointers.size && Math.abs(vx) + Math.abs(vy) <= 0.01 &&
      (atRest || recede > 0) && (state.decorative || (state.turning && !rotationPause.pending));
    const autoRotate = turning && !animating && !switching && spin === TURN_SPEED;
    if ((state.landing && !state.paused && !state.reduced) || autoRotate) {
      if (now + 0.5 < nextRotation) return update();
      if (now - nextRotation > ROTATION_INTERVAL) nextRotation = now;
      nextRotation += ROTATION_INTERVAL;
    }
    if (portraits.advance(now, state.reduced)) update();
    const elapsed = now - last;
    const dt = clamp(elapsed / 1000, 0, 0.05);
    last = now;
    const box = viewport.frame(state.hero, state.reduced, dt, recede);
    const resized = box.width !== width || box.height !== height;
    ({ width, height, x: left, y: top } = box);
    if (!width || !height) return;
    if (pendingDive) {
      const next = pendingDive;
      pendingDive = null;
      diveTo(next.depth, next.ids, { force: next.force });
    }
    // A requested Reset also works on a still result or while zoomed in.
    // The automatic return only runs while the idle orbit is allowed.
    if (zooming.returning === "idle" && (!turning || state.decorative)) zooming.interrupt();
    if (turning && camera.rotation && !state.decorative && !animating) zooming.returnHome("idle");
    const restoring = !!zooming.returning;
    const previousZoom = camera.zoom;
    animating = zooming.advance(animating ? Math.min(0.1, elapsed / 1000) : 1 / 60, state.reduced);
    if (state.landing && previousZoom !== camera.zoom) {
      // Follow the actual lens, even on a mid-turn reversal or a slow frame.
      if (camera.zoom === 1) canvas.style.removeProperty("--landing-edge");
      else canvas.style.setProperty("--landing-edge", Math.min(1, (camera.zoom - 1) / 0.18).toString());
    }
    if (animating) update();
    if (!animating && !state.reduced && !pointers.size && Math.abs(vx) + Math.abs(vy) > 0.01) {
      turn(vx * dt, vy * dt);
      vx *= Math.exp(-7 * dt);
      vy *= Math.exp(-7 * dt);
    }
    if (restoring && !animating) update();
    // Ease the rotation in and to rest. A press, pause or reduced motion stops it at once.
    if (restoring || state.reduced || state.paused || pointers.size) spin = 0;
    else {
      const speed = turning ? TURN_SPEED : 0;
      spin += (speed - spin) * (1 - Math.exp(-6 * dt));
      if (Math.abs(spin - speed) < TURN_SPEED / 50) spin = speed;
    }
    if (spin) {
      // The decorative background can turn while preserving a manual tilt.
      if (camera.rotation) rotateGlobe(camera, dt * spin, 0);
      else camera.yaw += dt * spin;
      update();
    }
    const view = projection(width, height, camera, state.hero, centre());
    // Behind the conversation the Globe shows the catalogue, or the open detail.
    let emphasis = state.detail ? 1 : clamp(1 - recede, 0, 1);
    // Let ranked portraits return to their catalogue positions as the
    // landing Globe starts turning. A new selection interrupts the fade.
    const leaving = state.landing && !state.paused && !state.reduced && !state.answer && answer;
    if (leaving) {
      fadeStart ||= now;
      emphasis = Math.max(0, 1 - (now - fadeStart) / 320);
      if (emphasis) update();
    } else {
      fadeStart = 0;
      activeId = state.activeId;
    }
    const shown = emphasis ? leaving || state.answer : null;
    if (answer !== shown) {
      answer = shown;
      // While the layout changes, the answer fades with it and needs no entrance of its own.
      start = switching ? 0 : now;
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
    ctx.save();
    if (switching) viewport.clip();
    const selector = state.recede ? clamp(1 - recede, 0, 1) : Number(!state.decorative);
    const still = state.landing && answer && !leaving && !animating && !resized && !state.reduced;
    if (still) rankingLayer ??= createLandingLayer(canvas.ownerDocument.createElement("canvas"));
    const frame = { ...state, answer, activeId, emphasis, selector, font, dots, progress, hover: hover?.marker?.id };
    hits = draw(ctx, view, frame, visibility, request, still ? rankingLayer : undefined);
    ctx.restore();
    firstPaint = false;
    if (visibility.finish()) update();
    continuous = !!raf;
  }
  function pick(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - left, y = e.clientY - rect.top - top;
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
      rotationPause.clear();
      pendingDive = null;
    }
    vx = vy = 0;
    preview();
    update();
  }
  function resetView() {
    rotationPause.clear();
    pendingDive = null;
    vx = vy = spin = 0;
    zooming.returnHome("manual");
    preview();
    update();
    read().onResetView?.();
  }
  function pan(dx: number, dy: number) {
    const state = read();
    const view = projection(width, height, camera, state.hero, centre());
    zooming.pan(dx, dy, view.radius / camera.zoom);
    vx = vy = 0;
    update();
  }
  function zoom(distance: number, x = width * centre(), y = height / 2, fromUser = true) {
    if (fromUser) {
      if (!pointers.size) rotationPause.restart();
      pendingDive = null;
    }
    preview();
    const state = read();
    zooming.travel(distance, x, y, width, height, state.hero, centre());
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
    // Returning from behind the conversation, frame the markers for where the Globe will rest.
    const { width: w, height: h } = receded() ? viewport.beside() : { width, height };
    const view = projection(w, h, { ...camera, ...zooming.direction, zoom: 1, x: 0, y: 0 }, state.hero, centerX);
    const points = state.map.markers.filter((m) => ids.includes(m.id)).map((m) => view.project(m));
    if (!points.length) return zoom(Math.log(depth), undefined, undefined, false);
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const spread = Math.max(1, ...points.map((p) => Math.hypot(p.x - x, p.y - y)));
    const fit = clamp((0.42 * Math.min(w, h)) / spread, 1.4, depth);
    zooming.travel(Math.log(fit), x, y, w, h, state.hero, centerX);
    zooming.pan(w * centerX - x, h / 2 - y, view.radius);
    update();
  }
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(wheelDistance(e.deltaY, e.deltaMode, e.ctrlKey), e.offsetX - left, e.offsetY - top);
  }, { ...options, passive: false });
  canvas.addEventListener("pointerleave", () => preview(), options);
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    rotationPause.clear();
    zooming.interrupt();
    spin = 0;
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
      return zoom(pinchDistance(distance(e) / distance(old)), (e.offsetX + other.offsetX) / 2 - left, (e.offsetY + other.offsetY) / 2 - top);
    }
    if (e.shiftKey && zooming.target.zoom > 1) return pan(e.clientX - old.clientX, e.clientY - old.clientY);
    const dx = (e.clientX - old.clientX) * 0.006 / camera.zoom;
    const dy = (e.clientY - old.clientY) * 0.006 / camera.zoom;
    const dt = Math.max(16, e.timeStamp - old.timeStamp) / 1000;
    vx = clamp(dx / dt, -4, 4);
    vy = clamp(dy / dt, -4, 4);
    turn(dx, dy);
  }, options);
  function releasePointer(id: number) {
    const old = pointers.get(id);
    if (pointers.delete(id) && !pointers.size) rotationPause.restart();
    return old;
  }
  canvas.addEventListener("pointercancel", (e) => { releasePointer(e.pointerId); vx = vy = 0; }, options);
  canvas.addEventListener("pointerup", (e) => {
    const old = releasePointer(e.pointerId);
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
    rotationPause.restart();
    zooming.interrupt();
    vx = vy = spin = 0;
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
  return { zoom, diveTo, face: zooming.face, reset, resetView, update, destroy() {
    controller.abort();
    rotationPause.clear();
    viewport.destroy();
    cancelAnimationFrame(raf);
  } };
}
