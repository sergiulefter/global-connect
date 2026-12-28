import { returnGlobeHome } from "./globe-rotation";
import { clamp, initialCamera, mix, projection, type Camera, type Point } from "./globe-map";

// Input is logarithmic so reversing a gesture undoes its change at any depth.
export const zoomStep = 0.3;

const pinchGain = 1.35;
export const pinchDistance = (ratio: number) => Math.log(ratio) * pinchGain;
export function wheelDistance(delta: number, mode: number, pinch: boolean) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? 100 : 1);
  // Trackpad pinches arrive as Ctrl + wheel with much smaller deltas.
  return -clamp(pixels, -100, 100) * (pinch ? pinchGain : zoomStep) / 100;
}

export function createZoom(camera: Camera) {
  const target = { x: 0, y: 0, zoom: 1 };

  type ReturnMode = "idle" | "manual";
  let returning: { mode: ReturnMode; step: ReturnType<typeof returnGlobeHome> } | null = null;

  function returnHome(mode: ReturnMode) {
    // Pressing Reset during an idle return keeps the current easing curve.
    returning ??= { mode, step: returnGlobeHome(camera, initialCamera()) };
    if (mode === "manual") returning.mode = mode;
  }

  function interrupt() {
    if (!returning) return;
    returning = null;
    // A new gesture starts at the displayed depth, even halfway through Reset.
    target.x = camera.x;
    target.y = camera.y;
    target.zoom = camera.zoom;
  }

  // The landing story turns to face a marker as it moves closer. Capture
  // the current pose so reversing a step mid-transition never jumps.
  let shot: { from: Camera; yaw: number; pitch: number; elapsed: number } | null = null;
  function face(point?: Point) {
    const start = initialCamera();
    const yaw = point ? -Math.atan2(point.x, point.z) : start.yaw;
    const pitch = point ? Math.atan2(point.y, Math.hypot(point.x, point.z)) : start.pitch;
    const delta = yaw - camera.yaw;
    const shortest = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (!point && Math.abs(shortest) < 0.001 && Math.abs(camera.pitch - pitch) < 0.001) {
      shot = null;
      return;
    }
    shot = { from: { ...camera, yaw: yaw - shortest }, yaw, pitch, elapsed: 0 };
  }

  function reset(scope: "all" | "zoom") {
    returning = null;
    const start = initialCamera();
    // On entry to search, ease back from the current depth without turning.
    if (scope === "all") {
      shot = null;
      Object.assign(camera, start);
    }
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

  function travel(distance: number, x: number, y: number, width: number, height: number, hero: boolean, centerX = 0.5) {
    interrupt();
    const depth = Math.max(0, Math.log(target.zoom) + distance);
    const view = projection(width, height, { ...camera, ...target }, hero, centerX);
    const next = depth < 1e-8 ? 1 : Math.exp(depth);
    const change = 1 - next / target.zoom;
    pan((x - view.cx) * change, (y - view.cy) * change, view.radius / target.zoom, next);
  }

  function advance(dt: number, reduced: boolean) {
    if (returning) {
      if (!reduced && returning.step(Math.min(dt, 0.05))) return true;
      reset("all");
      return false;
    }
    if (shot) {
      shot.elapsed += dt;
      const t = reduced ? 1 : Math.min(1, shot.elapsed / 0.78);
      const progress = t * t * (3 - 2 * t);
      camera.yaw = mix(shot.from.yaw, shot.yaw, progress);
      camera.pitch = mix(shot.from.pitch, shot.pitch, progress);
      for (const axis of ["zoom", "x", "y"] as const) camera[axis] = mix(shot.from[axis], target[axis], progress);
      if (t < 1) return true;
      Object.assign(camera, target, { yaw: shot.yaw, pitch: shot.pitch });
      shot = null;
      return false;
    }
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

  return {
    travel, pan, advance, reset, target, face, returnHome, interrupt,
    get returning() { return returning?.mode; },
    get direction() { return shot ? { yaw: shot.yaw, pitch: shot.pitch } : undefined; },
  };
}
