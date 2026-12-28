import type { Camera, Point } from "./globe-map";

// A unit quaternion keeps the Globe rigid through the poles and lets the
// return take the shortest arc even after several turns on different axes.
export type Rotation = Point & { w: number };

function compose(a: Rotation, b: Rotation): Rotation {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z;
  const z = a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  const length = Math.hypot(x, y, z, w);
  return { x: x / length, y: y / length, z: z / length, w: w / length };
}

const roll = { x: 0, y: 0, z: Math.sin(-0.34 / 2), w: Math.cos(-0.34 / 2) };

function rotation(camera: Camera): Rotation {
  if (camera.rotation) return camera.rotation;
  const pitch = { x: Math.sin(camera.pitch / 2), y: 0, z: 0, w: Math.cos(camera.pitch / 2) };
  const yaw = { x: 0, y: Math.sin(camera.yaw / 2), z: 0, w: Math.cos(camera.yaw / 2) };
  return compose(roll, compose(pitch, yaw));
}

// Compute the three catalogue axes once per projection, outside the dot loop.
export function orientation(camera: Camera) {
  const { x, y, z, w } = rotation(camera);
  return {
    x: { x: 1 - 2 * (y * y + z * z), y: 2 * (x * y + w * z), z: 2 * (x * z - w * y) },
    y: { x: 2 * (x * y - w * z), y: 1 - 2 * (x * x + z * z), z: 2 * (y * z + w * x) },
    z: { x: 2 * (x * z + w * y), y: 2 * (y * z - w * x), z: 1 - 2 * (x * x + y * y) },
  };
}

export function rotateGlobe(camera: Camera, dx: number, dy: number) {
  const angle = Math.hypot(dx, dy);
  if (!angle) return;
  const scale = Math.sin(angle / 2) / angle;
  const drag = { x: -dy * scale, y: dx * scale, z: 0, w: Math.cos(angle / 2) };
  camera.rotation = compose(drag, rotation(camera));
}

// Capture the settled pose, including any inertia and pre-drag idle rotation.
// Dropping this animation leaves the last drawn orientation ready to grab.
export function returnGlobeHome(camera: Camera, home: Camera) {
  const from = rotation(camera), to = rotation(home);
  const inverse = { x: -from.x, y: -from.y, z: -from.z, w: from.w };
  const delta = compose(to, inverse);
  const length = Math.hypot(delta.x, delta.y, delta.z);
  // Opposite quaternion signs describe the same pose.
  const halfAngle = Math.atan2(length, Math.abs(delta.w));
  const { zoom, x, y } = camera;
  const depth = Math.log(zoom);
  const duration = 0.65 + 1.15 * Math.max(halfAngle / (Math.PI / 2), Math.min(1, depth / 2));
  let elapsed = 0;
  return (dt: number) => {
    elapsed += dt;
    if (elapsed >= duration || (length < 1e-8 && zoom === 1)) {
      Object.assign(camera, home);
      return false;
    }
    const t = elapsed / duration;
    const progress = t * t * (3 - 2 * t);
    // Keep an off-centre zoom on its original path as the Globe turns home.
    if (zoom > 1) {
      camera.zoom = Math.exp(depth * (1 - progress));
      const remaining = (camera.zoom - 1) / (zoom - 1);
      camera.x = x * remaining;
      camera.y = y * remaining;
    }
    if (length < 1e-8) return true;
    const angle = halfAngle * progress;
    const scale = (delta.w < 0 ? -1 : 1) * Math.sin(angle) / length;
    camera.rotation = compose({
      x: delta.x * scale, y: delta.y * scale, z: delta.z * scale, w: Math.cos(angle),
    }, from);
    return true;
  };
}

// Wake the camera once after the last gesture, without painting idle frames.
export function createRotationPause(wake: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(timer);
    timer = undefined;
  }
  function restart() {
    clear();
    timer = setTimeout(() => {
      timer = undefined;
      wake();
    }, 4000);
  }
  return { restart, clear, get pending() { return timer !== undefined; } };
}
