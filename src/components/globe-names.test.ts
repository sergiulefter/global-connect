import { describe, expect, it, vi } from "vitest";
import { createNames } from "./globe-names";
import { catalogueLabels, type Visible } from "./globe-labels";
import { initialCamera, projection } from "./globe-map";
import type { Hit } from "./globe-ranks";

const ctx = {
  measureText: (s: string) => ({ width: s.length * 7 }),
  canvas: { ownerDocument: { createElement: () => ({ getContext: () => ({ scale() {}, fillText() {} }) }) } },
  getTransform: () => ({ a: 1 }),
  beginPath() {}, roundRect() {}, fill() {}, stroke() {}, drawImage() {},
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
    return names.place(id, point, slot, box, "x", (b) => b.x >= minX, hits);
  }
  const paint = () => names.paint(ctx, false, "#ffffff", "#000000");
  const current = () => names.get(id);
  frame(true);
  return { frame, place, paint, point, hits, current, names };
}

describe("Globe names", () => {
  it("moves the same rendered text by subpixels on both axes at the stage pixel density", () => {
    const { frame, place, point, names } = setup();
    const drawImage = vi.fn();
    const stage = { ...ctx, drawImage, getTransform: () => ({ a: 2 }) } as unknown as CanvasRenderingContext2D;
    place(0, 140);
    names.paint(stage, false, "white", "black");
    point.x += 0.125;
    frame();
    place(0, 140.125);
    names.paint(stage, false, "white", "black");
    // Outgoing names continue to follow their portrait.
    point.y -= 0.0625;
    frame();
    names.paint(stage, false, "white", "black");
    const [first, second, third] = drawImage.mock.calls;
    expect(second[0]).toBe(first[0]);
    expect(third[0]).toBe(first[0]);
    expect(second[1] - first[1]).toBe(0.125);
    expect(third[2] - second[2]).toBe(-0.0625);
    expect(second[3] * 2).toBe(first[0].width);
    expect(second[4] * 2).toBe(first[0].height);
  });

  it("tracks small changes in clearance without jumping to the next two-pixel step", () => {
    const { frame, place, current } = setup();
    place(0, 140);
    for (let i = 1; i <= 24 * 8; i++) {
      frame();
      const edge = 140 + i * 0.125;
      expect(place(0, 140, edge)).toBe(true);
      expect(current()!.box.x).toBeGreaterThanOrEqual(edge);
      expect(current()!.box.x - edge).toBeLessThanOrEqual(1 / 64);
    }
  });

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

  it("keeps Explore names below the portrait as they fade in and out around an obstacle", () => {
    const { names, frame, point, hits, current, paint } = setup();
    const view = projection(900, 600, initialCamera(), true);
    const m = { ...point, name: "Example", type: "Creator", r: 16 } as Visible;
    const labels = catalogueLabels(ctx, view, hits, names, true);
    expect(labels.place(m)).toBe(true);
    function tick(blocked: boolean) {
      point.x += 0.125;
      point.y -= 0.25;
      Object.assign(m, point);
      frame();
      if (blocked) hits.push({ x: m.x + 35, y: m.y + 26, w: 10, h: 10 });
      expect(labels.place(m)).toBe(!blocked);
      paint();
      const box = current()?.box;
      if (box) {
        expect(box.x + box.w / 2).toBeCloseTo(m.x);
        expect(box.y).toBeCloseTo(m.y + m.r + 9);
      }
    }
    tick(true);
    expect(current()!.alpha).toBeCloseTo(0.9);
    expect(hits).toHaveLength(1);
    for (let i = 0; i < 10; i++) tick(true);
    expect(current()).toBeUndefined();
    tick(false);
    expect(current()!.alpha).toBeCloseTo(0.1);
  });

  it("waits for clearance at either edge even if a side is free in Explore", () => {
    const { names, point, hits, current, frame } = setup();
    const view = projection(900, 600, initialCamera(), true);
    const m = { ...point, name: "Example", type: "Creator", r: 16 } as Visible;
    const labels = catalogueLabels(ctx, view, hits, names, true);
    for (const x of [22, view.width - 22]) {
      frame(true);
      m.x = x;
      expect(labels.place(m, true)).toBe(false);
      expect(hits).toHaveLength(0);
    }
    m.x = 150;
    expect(labels.place(m)).toBe(true);
    expect(current()!.slot).toBe(0);
    expect(current()!.alpha).toBe(1);
  });

  it("keeps a left-hand name anchored when hover adds the Talent type", () => {
    const { names, frame, point, hits, current } = setup();
    const m = { ...point, name: "A", type: "Creator", r: 16 } as Visible;
    const view = projection(900, 600, initialCamera(), true);
    hits.push({ x: 100, y: 145, w: 150, h: 40 });
    catalogueLabels(ctx, view, hits, names, false).place(m);
    const before = current()!.box.x;
    expect(current()!.slot).toBe(1);
    for (const hot of [true, true, false]) {
      frame();
      catalogueLabels(ctx, view, hits, names, false).place(m, hot);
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

it("reuses fitted labels until the width or loaded font changes", () => {
  const names = createNames();
  const measureText = vi.fn(ctx.measureText);
  const stage = { ...ctx, measureText } as CanvasRenderingContext2D;
  const name = "NIBIRU";
  expect(names.fit(stage, name, 28)).toEqual({ text: "NIB…", width: 28 });
  measureText.mockClear();
  expect(names.fit(stage, name, 28).text).toBe("NIB…");
  expect(measureText).not.toHaveBeenCalled();
  expect(names.fit(stage, name, 60).text).toBe(name);
  measureText.mockImplementation((text) => ({ width: text.length * 4 }) as TextMetrics);
  names.resetMeasurements();
  expect(names.fit(stage, name, 28)).toEqual({ text: name, width: 24 });
});
