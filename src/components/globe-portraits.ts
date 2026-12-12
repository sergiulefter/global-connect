import sources from "../../public/assets/talents/sources.json";
import { clamp, tau, type Marker } from "./globe-map";
import { sphere } from "./globe-surface";

export type Portrait = HTMLCanvasElement;

/** The manifest only covers the Dataset. New Talents keep their Division sphere. */
export function loadPortraits(markers: Marker[], redraw: (marker: Marker) => void) {
  const loading: HTMLImageElement[] = [];
  for (const marker of markers) {
    if (marker.kind !== "talent" || !Object.hasOwn(sources, marker.id)) continue;
    const { focus } = sources[marker.id as keyof typeof sources];
    const image = new Image();
    image.onload = () => {
      marker.portrait = preparePortrait(image, focus, marker.color);
      redraw(marker);
    };
    image.src = `/assets/talents/${marker.id}.webp`;
    loading.push(image);
  }
  return () => {
    for (const image of loading) image.onload = null;
  };
}

// Crop, mask and light each portrait once. Rotation only needs a scaled blit.
function preparePortrait(image: HTMLImageElement, [cx, cy, fraction]: number[], color: string) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const ctx = tile.getContext("2d")!;
  const r = 80;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const size = fraction * Math.min(w, h);
  const sx = clamp(cx * w - size / 2, 0, w - size);
  const sy = clamp(cy * h - size / 2, 0, h - size);
  ctx.beginPath();
  ctx.arc(128, 128, r, 0, tau);
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.shadowColor = color + "80";
  ctx.shadowBlur = r * 0.6;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.clip();
  ctx.drawImage(image, sx, sy, size, size, 48, 48, 2 * r, 2 * r);
  return tile;
}

export function drawTalent(ctx: CanvasRenderingContext2D, marker: Marker, x: number, y: number, r: number, white: string) {
  if (!marker.portrait) return sphere(ctx, x, y, r, marker.color, white, marker.external);
  const half = r * 1.6;
  ctx.drawImage(marker.portrait, x - half, y - half, 2 * half, 2 * half);
  if (marker.external) {
    ctx.save();
    ctx.strokeStyle = marker.color;
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, tau);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.restore();
  }
}
