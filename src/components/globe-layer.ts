import type { Frame } from "./globe-draw";
import { mix, type GlobeEntry, type Point, type Projection } from "./globe-map";
import { network } from "./globe-paths";
import { surface } from "./globe-surface";

export function drawLayer(ctx: CanvasRenderingContext2D, view: Projection, frame: Frame, active?: GlobeEntry) {
  const { map, dots, detail, emphasis, answer, hover, glow } = frame;
  const points = new Map<string, Point & { clarity: number }>();
  for (const marker of map.markers) {
    // Every link at this marker shares the same depth and focus.
    const point = { x: 0, y: 0, z: 0, clarity: 0 };
    view.projectInto(marker, point, false);
    point.clarity = view.clarity(point.z);
    points.set(marker.id, point);
  }
  const opacity = answer?.opportunities.length ? mix(1, detail ? 0.32 : 0.62, emphasis) : 1;
  surface(ctx, view, map, dots, opacity, frame.landing);
  const linked = network(ctx, map, view, points, detail ? undefined : hover, active, detail, glow, emphasis);
  return { points, linked };
}

// During a ranking reveal only the rank lines, portraits and labels fade.
// Keep one full-resolution snapshot of the stationary shell and links.
// Moving cameras and the changing question links always draw directly.
export function createLandingLayer(canvas: HTMLCanvasElement): typeof drawLayer {
  const ctx = canvas.getContext("2d")!;
  let previous: { keys: unknown[]; layer: ReturnType<typeof drawLayer> } | undefined;
  return (front, view, frame, active) => {
    const { width, height } = front.canvas;
    const scale = front.getTransform().a;
    const keys = [
      width, height, scale, view.width, view.height, view.cx, view.cy, view.yaw, view.pitch, view.zoom,
      frame.map, frame.dots, frame.detail, frame.emphasis, frame.answer, active, frame.glow, frame.hover,
    ];
    const cached = previous;
    if (!cached || keys.some((key, i) => key !== cached.keys[i])) {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.resetTransform();
      ctx.clearRect(0, 0, width, height);
      ctx.scale(scale, scale);
      previous = { keys, layer: drawLayer(ctx, view, frame, active) };
    }
    front.save();
    front.resetTransform();
    front.drawImage(canvas, 0, 0);
    front.restore();
    return previous!.layer;
  };
}
