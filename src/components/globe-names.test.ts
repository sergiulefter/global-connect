import { describe, expect, it } from "vitest";
import { createNames } from "./globe-names";
import { catalogueLabels, type Visible } from "./globe-labels";
import { initialCamera, projection } from "./globe-map";
import type { Hit } from "./globe-ranks";

const ctx = {
  measureText: (s: string) => ({ width: s.length * 7 }),
  beginPath() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {},
} as unknown as CanvasRenderingContext2D;

function setup() {
  const names = createNames();
  const id = "label:a";
  const point = { id: "a", x: 180, y: 120, z: 0 };
  const hits: Hit[] = [];
  function frame(instant = false) {
    hits.length = 0;
    names.begin(0.024, instant);
    names.follow(new Map([[point.id, point]]));
  }
  function place(slot: number, x: number, minX = 0) {
    const box = { x, y: 150, w: 80, h: 26, text: "A" };
    return names.place(id, point, slot, box, true, (b) => b.x >= minX, hits);
  }
  const paint = () => names.paint(ctx, false, "#ffffff", "#000000");
  const current = () => names.get(id);
  frame(true);
  return { frame, place, paint, point, hits, current, names };
}

describe("Globe names", () => {
  it("slides along the same side while following the full movement of the portrait", () => {
    const { frame, place, point, current, hits } = setup();
    place(0, 140);
    point.x += 30;
    frame();
    expect(place(0, 170, 182)).toBe(true);
    expect(current()!.box.x).toBeGreaterThan(170);
    expect(current()!.box.x).toBeLessThan(182);
    expect(hits[0].x).toBe(current()!.box.x);
    for (let i = 0; i < 4; i++) {
      frame();
      place(0, 170, 182);
    }
    expect(current()!.box.x).toBe(182);
    expect(current()!.alpha).toBe(1);
  });

  it("fades fully before changing sides, even after a large placement correction", () => {
    const { frame, place, paint, current, hits } = setup();
    place(0, 140);
    frame();
    expect(place(0, 240)).toBe(false);
    expect(place(1, 260)).toBe(false);
    paint();
    expect(current()!.box.x).toBe(140);
    expect(current()!.alpha).toBeCloseTo(0.9);
    expect(hits).toHaveLength(0);
    for (let i = 0; i < 10; i++) {
      frame();
      paint();
    }
    expect(current()).toBeUndefined();
    frame();
    expect(place(1, 260)).toBe(true);
    expect(current()!.alpha).toBeCloseTo(0.1);
  });

  it("keeps a left-hand name anchored when hover adds the Talent type", () => {
    const { names, frame, point, hits, current } = setup();
    const m = { ...point, name: "A", type: "Creator", r: 16 } as Visible;
    const view = projection(900, 600, initialCamera(), true);
    hits.push({ x: 100, y: 145, w: 150, h: 40 });
    catalogueLabels(ctx, view, hits, names).place(m);
    const before = current()!.box.x;
    expect(current()!.slot).toBe(1);
    for (const hot of [true, true, false]) {
      frame();
      catalogueLabels(ctx, view, hits, names).place(m, hot);
      expect(current()!.slot).toBe(1);
      expect(current()!.box.x).toBe(before);
      expect(!!current()!.extension).toBe(hot);
    }
  });

  it("removes a missing name immediately under reduced motion", () => {
    const { frame, place, paint, current, names } = setup();
    place(0, 140);
    frame(true);
    paint();
    expect(current()).toBeUndefined();
    expect(names.moving()).toBe(false);
  });
});
