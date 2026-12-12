import { describe, expect, it } from "vitest";
import { overlaps } from "./globe-ranks";
import { createVisibility } from "./globe-visibility";

describe("Globe visibility", () => {
  it("reverses a marker fade from the current opacity", () => {
    const visibility = createVisibility();
    const frame = (shown = false) => {
      visibility.begin(0.016, false);
      const alpha = visibility.show("a", shown);
      const moving = visibility.finish();
      return { alpha, moving };
    };
    expect(frame(true)).toEqual({ alpha: 1, moving: false });
    expect(frame().alpha).toBeCloseTo(0.9);
    expect(frame().alpha).toBeCloseTo(0.8);
    expect(visibility.get("a")).toMatchObject({ shown: false });
    expect(frame(true).alpha).toBeCloseTo(0.9);
    expect(frame(true)).toEqual({ alpha: 1, moving: false });
    for (let i = 0; i < 12; i++) frame();
    expect(visibility.get("a")).toBeUndefined();
    expect(frame()).toEqual({ alpha: 0, moving: false });
  });

  it("ignores idle time, removes offscreen entries and shows hover immediately", () => {
    const visibility = createVisibility();
    visibility.begin(0, false);
    visibility.show("a", true);
    visibility.finish();
    visibility.begin(10, false);
    expect(visibility.show("b", true)).toBeCloseTo(1 / 30 / 0.16);
    expect(visibility.show("c", true, true)).toBe(1);
    expect(visibility.finish()).toBe(true);
    expect(visibility.get("a")).toBeUndefined();
  });

  it("skips fades and extra frames with reduced motion", () => {
    const visibility = createVisibility();
    for (const shown of [true, false, true]) {
      visibility.begin(0.016, true);
      expect(visibility.show("a", shown)).toBe(shown ? 1 : 0);
      expect(visibility.finish()).toBe(false);
    }
  });

  it("keeps passing portraits visible when only their square corners intersect", () => {
    const a = { x: 0, y: 0, w: 40, h: 40, round: true };
    const b = { ...a, x: 30, y: 30 };
    expect(overlaps(a, b, 0)).toBe(false);
    expect(overlaps(a, b, 3)).toBe(true);
    expect(overlaps(a, { ...b, round: false }, 0)).toBe(true);
  });
});
