import { createHash } from "node:crypto";
import sharp from "sharp";
import assets from "./portrait-assets.json";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import sources from "../../public/assets/talents/sources.json";
import { drawTalent, loadPortraits, pendingPortrait } from "./globe-portraits";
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

it("versions each crop by its actual WebP content at both display sizes", async () => {
  expect(Object.keys(assets)).toEqual(Object.keys(sources));
  for (const sizes of Object.values(assets)) {
    for (const size of [96, 256] as const) {
      const hash = sizes[size];
      const bytes = readFileSync(join("public/assets/talents/thumbs", `${size}-${hash}.webp`));
      expect(createHash("sha256").update(bytes).digest("hex").slice(0, 20)).toBe(hash);
      expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: size, height: size });
    }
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

it("blends the skeleton and photo without changing the opacity of other markers", () => {
  const opacity: number[] = [];
  const ctx = {
    globalAlpha: 0.8, beginPath() {}, arc() {}, stroke() {},
    fill() { opacity.push(this.globalAlpha); },
    drawImage() { opacity.push(this.globalAlpha); },
  };
  const marker = { ...markers[0], portrait: {} as HTMLCanvasElement, portraitAlpha: 0.25 };
  drawTalent(ctx as unknown as CanvasRenderingContext2D, marker, 10, 20, 8, {} as Catalogue);
  expect(opacity[0]).toBeCloseTo(0.6);
  expect(opacity[1]).toBeCloseTo(0.6);
  expect(opacity[2]).toBeCloseTo(0.2);
  expect(ctx.globalAlpha).toBe(0.8);
});

it("reveals each portrait once, keeps progress on upgrade and skips motion when requested", () => {
  const images: HTMLImageElement[] = [];
  vi.stubGlobal("Image", class {
    naturalWidth = 96;
    constructor() { images.push(this as unknown as HTMLImageElement); }
  });
  const context = { beginPath() {}, arc() {}, stroke() {}, clip() {}, drawImage() {} };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const anchor = vi.fn();
    const loader = loadPortraits({} as Catalogue, vi.fn(), anchor);
    const first = { ...markers[0] }, second = { ...markers[1] };
    loader.request(first);
    images[0].onload!(new Event("load"));
    expect(pendingPortrait(first)).toBe(true);
    expect(loader.advance(1000, false)).toBe(true);
    loader.advance(1080, false);
    expect(first.portraitAlpha).toBe(0.5);
    expect(pendingPortrait(first)).toBe(false);
    loader.request(first, true);
    images[1].onload!(new Event("load"));
    expect(first.portraitAlpha).toBe(0.5);
    expect(loader.advance(1160, false)).toBe(false);
    expect(first.portraitAlpha).toBe(1);
    expect(anchor).toHaveBeenLastCalledWith(first);
    loader.request(second);
    images[2].onload!(new Event("load"));
    expect(loader.advance(1200, true)).toBe(false);
    expect(second.portraitAlpha).toBe(1);
    expect(anchor).toHaveBeenLastCalledWith(second);
  } finally {
    vi.unstubAllGlobals();
  }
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
    loader.request(markers[20], false, true);
    loader.request(markers[20]);
    expect(images).toHaveLength(1);
    expect(images[0].fetchPriority).toBe("high");
    const hash = assets[markers[20].id as keyof typeof assets][96];
    expect(images[0].src).toBe(`/assets/talents/thumbs/96-${hash}.webp`);
    markers.forEach((m) => loader.request(m));
    expect(images).toHaveLength(12);
    expect(images.slice(1).every((image) => image.fetchPriority !== "high")).toBe(true);
    loader.destroy();
    expect(images.every((image) => image.onload === null && image.onerror === null)).toBe(true);
    expect(images[0].removeAttribute).toHaveBeenCalledWith("src");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("retains a visible crop while upgrading, and falls back once on a failed large request", () => {
  const images: HTMLImageElement[] = [];
  vi.stubGlobal("Image", class {
    constructor() { images.push(this as unknown as HTMLImageElement); }
  });
  try {
    const loader = loadPortraits({} as Catalogue, vi.fn());
    const small = {} as HTMLCanvasElement;
    const visible = { ...markers[0], portrait: small };
    loader.request(visible, true);
    expect(images[0].src).toContain("/256-");
    expect(visible.portrait).toBe(small);
    images[0].onerror!(new Event("error"));
    loader.request(visible, true);
    expect(visible.portrait).toBe(small);
    expect(images).toHaveLength(1);
    loader.request(markers[1], true);
    images[1].onerror!(new Event("error"));
    expect(images[2].src).toContain("/96-");
    loader.request(markers[1], true);
    expect(images).toHaveLength(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
