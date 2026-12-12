import { describe, expect, it } from "vitest";
import { initialCamera, projection } from "./globe-map";
import { createZoom, keyFade, pinchDistance, wheelDistance, zoomStep } from "./globe-zoom";

function setup() {
  const camera = initialCamera();
  const zoom = createZoom(camera);
  const move = (distance: number) => zoom.travel(distance, 365, 240, 900, 600, false);
  const tick = () => zoom.advance(1 / 60, false);
  const settle = () => {
    for (let frame = 0; frame < 180; frame++) {
      if (!tick()) return;
    }
    throw new Error("Globe camera did not settle");
  };
  return { camera, zoom, move, tick, settle };
}

describe("Globe zoom", () => {
  it("returns to 1× on search entry, cancelling pending travel and pan but keeping orientation", () => {
    const { camera, zoom, move, tick, settle } = setup();
    camera.yaw = 0.62;
    camera.pitch = -0.21;
    const start = { ...camera };
    move(3 * zoomStep);
    zoom.pan(48, -30, 250);
    tick();
    const depth = camera.zoom;
    expect(camera.x).not.toBe(0);
    expect(camera.y).not.toBe(0);
    zoom.reset("zoom");
    tick();
    expect(camera.zoom).toBeLessThan(depth);
    expect(camera.zoom).toBeGreaterThan(1);
    settle();
    expect(camera).toEqual(start);
    zoom.reset("all");
    expect(camera).toEqual(initialCamera());
  });

  it("recentres immediately on search entry with reduced motion", () => {
    const { camera, zoom, move } = setup();
    camera.yaw = 0.62;
    const start = { ...camera };
    move(4 * zoomStep);
    zoom.advance(0, true);
    zoom.reset("zoom");
    expect(zoom.advance(0, true)).toBe(false);
    expect(camera).toEqual(start);
  });

  it("shifts emphasis from the shell to Project links at the same depths in both directions", () => {
    const { camera, move, settle } = setup();
    const interior = () => projection(900, 600, camera, true).interior;
    expect(interior()).toBe(0);
    move(zoomStep);
    settle();
    const partial = interior();
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    move(zoomStep);
    settle();
    expect(interior()).toBe(1);
    move(-zoomStep);
    settle();
    expect(interior()).toBeCloseTo(partial);
    move(-zoomStep);
    settle();
    expect(interior()).toBe(0);
  });

  it("fades the Explore key at the same depths in both directions", () => {
    const { camera, move, settle } = setup();
    const fade = () => keyFade(camera.zoom, false);
    expect(fade()).toBe(0);
    move(zoomStep);
    settle();
    const partial = fade();
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    expect(keyFade(camera.zoom, true)).toBe(1);
    move(zoomStep);
    settle();
    expect(fade()).toBe(1);
    move(-zoomStep);
    settle();
    expect(fade()).toBeCloseTo(partial);
    move(-zoomStep);
    settle();
    expect(fade()).toBe(0);
    expect(keyFade(camera.zoom, true)).toBe(0);
  });

  it("amplifies touch and trackpad pinches equally and eases in both directions", () => {
    const { camera, tick, move, settle } = setup();
    const distance = pinchDistance(1.2);
    expect(distance).toBeCloseTo(wheelDistance(-100 * Math.log(1.2), 0, true));
    expect(Math.exp(distance)).toBeCloseTo(1.28, 2);
    move(distance);
    tick();
    expect(camera.zoom).toBeGreaterThan(1);
    expect(camera.zoom).toBeLessThan(1.2);
    settle();
    expect(camera.zoom).toBeCloseTo(Math.exp(distance));
    move(-distance);
    tick();
    expect(camera.zoom).toBeGreaterThan(1);
    settle();
    expect(camera).toEqual(initialCamera());
  });

  it("keeps zooming past the far edge until the user reverses direction", () => {
    const { camera, move, settle, tick } = setup();
    camera.yaw = 0.62;
    camera.pitch = 0.73;
    const start = { ...camera };
    const view = () => projection(900, 600, camera, false);
    const step = wheelDistance(-100, 0, false);
    for (let i = 0; i < 5; i++) move(step);
    settle();
    expect(view().clarity(-1)).toBeCloseTo(1);
    expect(camera.zoom).toBeCloseTo(Math.exp(5 * step));
    move(10 * step);
    settle();
    expect(camera.zoom).toBeCloseTo(Math.exp(15 * step));
    expect(view().pastGlobe).toBe(true);
    expect(tick()).toBe(false);
    expect(camera).toMatchObject({ yaw: start.yaw, pitch: start.pitch });
    move(-15 * step);
    settle();
    expect(camera).toEqual(start);
    expect(view().pastGlobe).toBe(false);
  });

  it("keeps direction and depth beyond the Globe with reduced motion", () => {
    const { camera, zoom, move } = setup();
    move(20 * zoomStep);
    expect(zoom.advance(0, true)).toBe(false);
    expect(camera.zoom).toBeCloseTo(Math.exp(20 * zoomStep));
    expect(camera.yaw).toBe(initialCamera().yaw);
    expect(camera.pitch).toBe(initialCamera().pitch);
    move(-20 * zoomStep);
    zoom.advance(0, true);
    expect(camera).toEqual(initialCamera());
  });
});
