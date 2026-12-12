import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import sources from "../../public/assets/talents/sources.json";
import { drawTalent, loadPortraits } from "./globe-portraits";
import type { Catalogue, Marker } from "./globe-map";

it("provides a valid sourced local WebP and crop for every configured portrait", () => {
  const { talents } = readSeedFiles(join(process.cwd(), "data", "seed"));
  const talentIds = new Set(talents.map((t) => t.id));
  expect(Object.keys(sources).length).toBeGreaterThan(0);
  for (const [id, { page, image, focus }] of Object.entries(sources)) {
    expect(talentIds.has(id)).toBe(true);
    expect(new URL(page).protocol).toBe("https:");
    expect(new URL(image).protocol).toBe("https:");
    expect(focus).toHaveLength(3);
    expect(focus.every((value) => value > 0 && value <= 1)).toBe(true);
    const bytes = readFileSync(join(process.cwd(), "public", "assets", "talents", id + ".webp"));
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
});

const markers: Marker[] = Object.keys(sources).map((id) => ({
  id, kind: "talent", name: id, type: "", size: 7, color: "", x: 0, y: 0, z: 0,
}));

it("paints a neutral skeleton at the crop position before the photo is ready", () => {
  const ctx = { beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(), stroke: vi.fn(), drawImage: vi.fn() };
  const map = { raised: "raised", mark: "mark", lineStrong: "line" } as Catalogue;
  drawTalent(ctx as unknown as CanvasRenderingContext2D, markers[0], 10, 20, 8, map);
  expect(ctx.arc).toHaveBeenCalledWith(10, 20, 8, 0, Math.PI * 2);
  expect(ctx).toMatchObject({ fillStyle: "mark", strokeStyle: "line" });
  expect(ctx.fill).toHaveBeenCalledTimes(2);
  expect(ctx.drawImage).not.toHaveBeenCalled();
});

it("requests only chosen portraits, deduplicates across paints and releases outstanding images", () => {
  const images: HTMLImageElement[] = [];
  vi.stubGlobal("Image", class {
    removeAttribute = vi.fn();
    constructor() { images.push(this as unknown as HTMLImageElement); }
  });
  try {
    const loader = loadPortraits({ markers } as Catalogue, vi.fn());
    expect(images).toHaveLength(0);
    loader.request(markers[20]);
    loader.request(markers[20]);
    expect(images).toHaveLength(1);
    expect(images[0].src).toBe(`/assets/talents/${markers[20].id}.webp`);
    markers.forEach(loader.request);
    expect(images).toHaveLength(12);
    loader.destroy();
    expect(images.every((image) => image.onload === null && image.onerror === null)).toBe(true);
    expect(images[0].removeAttribute).toHaveBeenCalledWith("src");
  } finally {
    vi.unstubAllGlobals();
  }
});
