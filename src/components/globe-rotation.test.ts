import { describe, expect, it, vi } from "vitest";
import { initialCamera, projection, tau, type Point } from "./globe-map";
import { createRotationPause, orientation, returnGlobeHome, rotateGlobe } from "./globe-rotation";
import { createZoom } from "./globe-zoom";

function setup() {
  const camera = initialCamera();
  const view = () => projection(1440, 800, camera, false);
  const marker = { x: 0.21, y: -0.3, z: 0.86 };
  return { camera, view, project: () => view().project(marker) };
}

function expectSame(actual: Point, expected: Point) {
  for (const axis of ["x", "y", "z"] as const) expect(actual[axis]).toBeCloseTo(expected[axis], 8);
}

describe("Interactive Globe rotation", () => {
  it.each([-1, 1])("continues through both poles for repeated vertical turns (%i)", (sign) => {
    const { camera, project } = setup();
    const start = project();
    for (let i = 1; i <= 144; i++) {
      rotateGlobe(camera, 0, sign * tau / 72);
      if (i % 72 === 36) expect(project().z).toBeCloseTo(-start.z);
      if (i % 72 === 0) expectSame(project(), start);
    }
  });

  it.each([Math.PI / 2, Math.PI, 1.5 * Math.PI])("keeps rightward drags moving right after %f radians", (angle) => {
    const { camera, view } = setup();
    camera.yaw = camera.pitch = 0;
    rotateGlobe(camera, 0, angle);
    const axes = orientation(camera);
    const marker = { x: axes.x.z, y: axes.y.z, z: axes.z.z };
    const before = view().project(marker);
    expect(before.z).toBeCloseTo(1);
    rotateGlobe(camera, 0.1, 0);
    expect(view().project(marker).x).toBeGreaterThan(before.x);
    expect(view().project(marker).y).toBeCloseTo(before.y);
  });

  it.each([Math.PI, -Math.PI, 3 * tau + 0.1])("eases back to the original pose from %f radians", (angle) => {
    const { camera, project } = setup();
    const start = project();
    rotateGlobe(camera, 0, angle);
    const step = returnGlobeHome(camera, initialCamera());
    const positions = [orientation(camera).z];
    for (let frame = 0; frame < 120; frame++) {
      const moving = step(1 / 60);
      positions.push(orientation(camera).z);
      if (!moving) break;
    }
    const distances = positions.slice(1).map((p, i) => {
      const prev = positions[i];
      return Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    });
    const peak = Math.max(...distances);
    expect(peak).toBeLessThan(0.05);
    expect(distances[0]).toBeLessThan(peak / 10);
    expect(distances.at(-1)).toBeLessThan(peak / 10);
    if (angle > tau) expect(distances.reduce((a, b) => a + b)).toBeLessThan(0.11);
    expectSame(project(), start);
    expect(camera).toEqual(initialCamera());
  });

  it("can be grabbed mid-return after idle motion and mixed-axis gestures", () => {
    const { camera, project } = setup();
    const start = project();
    camera.yaw += tau + 0.8;
    rotateGlobe(camera, -1.5, 0.9);
    rotateGlobe(camera, 0, -2);
    const step = returnGlobeHome(camera, initialCamera());
    expect(step(0.41)).toBe(true);
    const midway = project();
    rotateGlobe(camera, 0.3, 0.2);
    rotateGlobe(camera, -0.3, -0.2);
    expectSame(project(), midway);
    const resume = returnGlobeHome(camera, initialCamera());
    expect(resume(0)).toBe(true);
    expectSame(project(), midway);
    expect(resume(2)).toBe(false);
    expectSame(project(), start);
  });

  it("reverses diagonal gestures and keeps the orientation through zoom resets", () => {
    const { camera, project } = setup();
    const zoom = createZoom(camera);
    const start = project();
    for (let i = 0; i < 80; i++) rotateGlobe(camera, 0.03, -0.04);
    const turned = project();
    zoom.travel(0.5, 720, 400, 1440, 800, false);
    zoom.advance(0, true);
    expect(project().z).toBeCloseTo(turned.z);
    zoom.reset("zoom");
    zoom.advance(0, true);
    expectSame(project(), turned);
    rotateGlobe(camera, -2.4, 3.2);
    expectSame(project(), start);
    rotateGlobe(camera, 0, Math.PI);
    zoom.reset("all");
    expectSame(project(), start);
  });
});

it("wakes once after the last interaction and cancels pending rotation on reset or teardown", () => {
  vi.useFakeTimers();
  try {
    const wake = vi.fn();
    const pause = createRotationPause(wake);
    expect(pause.pending).toBe(false);
    pause.restart();
    vi.advanceTimersByTime(3500);
    pause.restart();
    vi.advanceTimersByTime(3999);
    expect(pause.pending).toBe(true);
    expect(wake).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(pause.pending).toBe(false);
    expect(wake).toHaveBeenCalledOnce();
    pause.restart();
    pause.clear();
    vi.runAllTimers();
    expect(pause.pending).toBe(false);
    expect(wake).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

describe("Globe Reset view", () => {
  it.each([0, Math.PI])("eases zoom, pan and a %f radian turn together", (angle) => {
    const { camera } = setup();
    const zoom = createZoom(camera);
    rotateGlobe(camera, 0, angle);
    zoom.travel(Math.log(3), 280, 310, 1440, 800, false);
    zoom.advance(0, true);
    const start = { ...camera };
    zoom.returnHome("manual");
    expect(camera).toEqual(start);
    expect(zoom.advance(1 / 60, false)).toBe(true);
    expect(camera.zoom).toBeCloseTo(start.zoom, 2);
    for (let i = 0; i < 30; i++) zoom.advance(1 / 60, false);
    expect(camera.zoom).toBeGreaterThan(1);
    expect(camera.zoom).toBeLessThan(start.zoom);
    expect(camera.x / start.x).toBeCloseTo((camera.zoom - 1) / (start.zoom - 1));
    expect(camera.y / start.y).toBeCloseTo(camera.x / start.x);
    zoom.returnHome("manual");
    for (let i = 0; i < 80; i++) zoom.advance(1 / 60, false);
    expect(camera).toEqual(initialCamera());
    expect(zoom.returning).toBeUndefined();
  });

  it("uses the idle return curve immediately and keeps it when Reset is pressed again", () => {
    const { camera } = setup();
    rotateGlobe(camera, -2, 1);
    const idle = { ...camera };
    const manual = createZoom(camera);
    const automatic = createZoom(idle);
    manual.returnHome("manual");
    automatic.returnHome("idle");
    for (let i = 0; i < 110; i++) {
      if (i === 20) automatic.returnHome("manual");
      automatic.advance(1 / 60, false);
      manual.advance(1 / 60, false);
      expect(camera).toEqual(idle);
    }
    expect(camera).toEqual(initialCamera());
  });

  it("interrupts a reset at the visible depth and respects reduced motion", () => {
    const { camera } = setup();
    const zoom = createZoom(camera);
    camera.yaw += 1.8;
    zoom.travel(1, 200, 200, 1440, 800, false);
    zoom.advance(0, true);
    zoom.returnHome("manual");
    for (let i = 0; i < 20; i++) zoom.advance(1 / 60, false);
    const caught = { ...camera };
    zoom.interrupt();
    expect(zoom.advance(1 / 60, false)).toBe(false);
    expect(camera).toEqual(caught);
    zoom.returnHome("manual");
    expect(zoom.advance(0, true)).toBe(false);
    expect(camera).toEqual(initialCamera());
  });
});
