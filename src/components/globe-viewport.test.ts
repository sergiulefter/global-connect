import { describe, expect, it, vi } from "vitest";
import { initialCamera, projection } from "./globe-map";
import { createGlobeHeight, globeViewport } from "./globe-viewport";

describe("Explore Globe above the Composer", () => {
  it("moves and shrinks together without overshooting in either direction", () => {
    const advance = createGlobeHeight();
    const view = (h: number) => projection(1440, h, initialCamera(), true);
    let height = advance(844, 0, false);
    for (const target of [562, 750, 844]) {
      const start = height;
      for (let frame = 0; frame < 60; frame++) {
        const previous = height;
        height = advance(target, 1 / 60, false);
        expect(height).toBeGreaterThanOrEqual(Math.min(previous, target));
        expect(height).toBeLessThanOrEqual(Math.max(previous, target));
        expect(view(height).radius / view(height).cy).toBeCloseTo(0.92);
        if (!frame) expect(Math.abs(height - start)).toBeLessThan(Math.abs(target - start) * 0.05);
      }
      expect(height).toBe(target);
    }
  });

  it("uses elapsed time and keeps velocity if the Composer closes mid-transition", () => {
    function run(fps: number) {
      const advance = createGlobeHeight();
      advance(844, 0, false);
      for (let i = 0; i < fps / 10; i++) advance(562, 1 / fps, false);
      return advance;
    }
    const advance = run(60);
    const height = advance(562, 0, false);
    expect(height).toBeCloseTo(run(120)(562, 0, false));
    expect(advance(750, 1 / 120, false)).toBeLessThan(height);
    expect(advance(750, 0, true)).toBe(750);
    expect(advance(750, 1 / 60, false)).toBe(750);
  });
});

it("keeps the mobile landing bitmap steady while the visible chapter shrinks, hides and grows", () => {
  const box = { clientWidth: 350, clientHeight: 357 };
  const main = { clientWidth: 390, clientHeight: 736 };
  const canvas = {
    parentElement: box, closest: () => main, style: { removeProperty() {} }, width: 0, height: 0,
  } as unknown as HTMLCanvasElement;
  const ctx = { setTransform: vi.fn() } as unknown as CanvasRenderingContext2D;
  let resize = () => {};
  vi.stubGlobal("window", { devicePixelRatio: 2 });
  vi.stubGlobal("ResizeObserver", class {
    constructor(notify: () => void) { resize = notify; }
    observe() {}
    disconnect() {}
  });
  try {
    const viewport = globeViewport(canvas, ctx, () => {}, true);
    for (const height of [357, 413, 330, 375, 0, 315]) {
      box.clientHeight = height;
      resize();
      expect(viewport.frame(false, false, 1 / 60).height).toBe(height);
      expect(canvas.height).toBe(1472);
    }
    main.clientHeight = 600;
    resize();
    expect(viewport.frame(false, false, 1 / 60).height).toBe(315);
    expect(canvas.height).toBe(1200);
    viewport.destroy();
  } finally {
    vi.unstubAllGlobals();
  }
});
