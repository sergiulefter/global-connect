import { clamp, initialCamera, projection, type Camera } from "./globe-map";

// Input is logarithmic so reversing a gesture undoes its change at any depth.
export const zoomStep = 0.3;

// Sample the rendered zoom so a reversed gesture retraces the same foreground.
export function keyFade(zoom: number, reduced: boolean) {
  if (reduced) return zoom > 1 ? 1 : 0;
  const t = clamp((zoom - 1) / 0.55, 0, 1);
  return t * t * (3 - 2 * t);
}

const pinchGain = 1.35;
export const pinchDistance = (ratio: number) => Math.log(ratio) * pinchGain;
export function wheelDistance(delta: number, mode: number, pinch: boolean) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? 100 : 1);
  // Trackpad pinches arrive as Ctrl + wheel with much smaller deltas.
  return -clamp(pixels, -100, 100) * (pinch ? pinchGain : zoomStep) / 100;
}

export function createZoom(camera: Camera) {
  const target = { x: 0, y: 0, zoom: 1 };

  function reset(scope: "all" | "zoom") {
    const start = initialCamera();
    // On entry to search, ease back from the current depth without turning.
    if (scope === "all") Object.assign(camera, start);
    target.x = start.x;
    target.y = start.y;
    target.zoom = start.zoom;
  }

  // Units of the unzoomed radius preserve the view when the list opens.
  function pan(dx: number, dy: number, radius: number, next = target.zoom) {
    const limit = next - 1;
    target.x = limit ? clamp(target.x + dx / radius, -limit, limit) : 0;
    target.y = limit ? clamp(target.y + dy / radius, -limit, limit) : 0;
    target.zoom = next;
  }

  function travel(distance: number, x: number, y: number, width: number, height: number, hero: boolean) {
    const depth = Math.max(0, Math.log(target.zoom) + distance);
    const view = projection(width, height, { ...camera, ...target }, hero);
    const next = depth < 1e-8 ? 1 : Math.exp(depth);
    const change = 1 - next / target.zoom;
    pan((x - view.cx) * change, (y - view.cy) * change, view.radius / target.zoom, next);
  }

  function advance(dt: number, reduced: boolean) {
    if (reduced) {
      Object.assign(camera, target);
      return false;
    }

    const ease = 1 - Math.exp(-dt * 15);
    const gap = Math.log(target.zoom) - Math.log(camera.zoom);
    const delta = clamp(gap * ease, -5 * dt, 5 * dt);
    const next = Math.abs(gap) < 0.0005 ? target.zoom : camera.zoom * Math.exp(delta);
    // Pan by the same fraction as magnification so the point under the pointer stays put.
    const fraction = camera.zoom === target.zoom ? ease : (next - camera.zoom) / (target.zoom - camera.zoom);
    for (const axis of ["x", "y"] as const) {
      const offset = target[axis] - camera[axis];
      camera[axis] = fraction === 1 || Math.abs(offset) < 0.0005 ? target[axis] : camera[axis] + offset * fraction;
    }
    camera.zoom = next;
    return camera.zoom !== target.zoom || camera.x !== target.x || camera.y !== target.y;
  }

  return { travel, pan, advance, reset, target };
}
