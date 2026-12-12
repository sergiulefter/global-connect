import sources from "../../public/assets/talents/sources.json";
import { clamp, tau, type Catalogue, type Marker } from "./globe-map";

export type Portrait = HTMLCanvasElement;

// Each paint requests the Anchor, ranked Talents and visible catalogue in
// that order. A completion schedules a new paint, so rotation replaces stale
// requests waiting for a slot even while the Globe is otherwise still.
export function loadPortraits(map: Catalogue, redraw: (marker: Marker) => void) {
  const loading = new Map<Marker, HTMLImageElement>();
  function request(marker: Marker) {
    if (marker.kind !== "talent" || marker.portrait || loading.has(marker)) return;
    const finish = (tile: Portrait) => {
      loading.delete(marker);
      marker.portrait = tile;
      redraw(marker);
    };
    const unavailable = () => finish(initials(marker.name, map));
    if (!Object.hasOwn(sources, marker.id)) return unavailable();
    if (loading.size >= 12) return;
    const { focus } = sources[marker.id as keyof typeof sources];
    const image = new Image();
    loading.set(marker, image);
    image.decoding = "async";
    image.onload = () => finish(preparePortrait(image, focus, marker.color));
    image.onerror = unavailable;
    image.src = `/assets/talents/${marker.id}.webp`;
  }
  function destroy() {
    for (const image of loading.values()) {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
    }
    loading.clear();
  }
  return { request, destroy };
}

export const pendingPortrait = (marker: Marker) => marker.kind === "talent" && !marker.portrait;

function initials(name: string, { panel, white }: Catalogue) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const ctx = tile.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(128, 128, 80, 0, tau);
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = white;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = white;
  ctx.font = "600 68px " + getComputedStyle(document.body).fontFamily;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
  ctx.fillText(text.toUpperCase(), 128, 128, 140);
  return tile;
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

export function drawTalent(ctx: CanvasRenderingContext2D, marker: Marker, x: number, y: number, r: number, map: Catalogue) {
  if (!marker.portrait) {
    // Same footprint as the crop, without a Talent's rim, label or hit target.
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = map.raised;
    ctx.fill();
    // A translucent highlight keeps the skeleton legible behind the Explore mask.
    ctx.fillStyle = map.mark;
    ctx.fill();
    ctx.strokeStyle = map.lineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }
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
