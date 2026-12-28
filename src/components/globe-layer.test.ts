import { expect, it, vi } from "vitest";
import { initialCamera, projection, type Catalogue } from "./globe-map";
import { createLandingLayer } from "./globe-layer";
import type { Frame } from "./globe-draw";

it("reuses stationary links through rank fades, invalidating on camera, size and story changes", () => {
  const ctx = { clearRect: vi.fn(), resetTransform() {}, scale: vi.fn() };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const front = {
    canvas: { width: 600, height: 400 }, getTransform: () => ({ a: 2 }),
    save() {}, restore() {}, resetTransform() {}, drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  // Look inside the shell to exercise the layer without a browser.
  const camera = { ...initialCamera(), zoom: 2 };
  const view = () => projection(300, 200, camera, false);
  const map = { markers: [], links: [] } as unknown as Catalogue;
  const frame: Frame = {
    map, landing: true, hero: false, dots: [], answer: null, activeId: null, detail: false,
    progress: 0, hover: undefined, font: "", emphasis: 1, selector: 0,
  };
  const draw = createLandingLayer(canvas as unknown as HTMLCanvasElement);
  const first = draw(front, view(), frame);
  expect(canvas).toMatchObject(front.canvas);
  expect(ctx.scale).toHaveBeenCalledWith(2, 2);
  expect(draw(front, view(), { ...frame, progress: 0.6 })).toBe(first);
  expect(ctx.clearRect).toHaveBeenCalledTimes(1);
  expect(front.drawImage).toHaveBeenCalledTimes(2);
  camera.yaw += 0.1;
  const rotated = draw(front, view(), frame);
  expect(rotated).not.toBe(first);
  front.canvas.width = 700;
  const resized = draw(front, view(), frame);
  expect(resized).not.toBe(rotated);
  expect(canvas.width).toBe(700);
  const detail = draw(front, view(), { ...frame, detail: true });
  expect(detail).not.toBe(resized);
  expect(draw(front, view(), { ...frame, detail: true, dots: [] })).not.toBe(detail);
  expect(draw(front, view(), { ...frame, detail: true, map: { ...map } })).not.toBe(detail);
});
