import assets from "./portrait-assets.json";
import { tau, type Catalogue, type Marker } from "./globe-map";

const files: Record<string, Record<96 | 256, string>> = assets;
export type Portrait = HTMLCanvasElement;

// Each paint requests the Anchor, ranked Talents and visible catalogue in
// that order. A completion schedules a new paint, so rotation replaces stale
// requests waiting for a slot even while the Globe is otherwise still.
export function loadPortraits(map: Catalogue, redraw: () => void, paintAnchor?: (marker: Marker) => void) {
  const loading = new Map<Marker, HTMLImageElement>();
  const upgraded = new WeakSet<Marker>();
  const fading = new Map<Marker, number | null>();

  // Use the camera clock so a paused Globe can finish revealing its portraits.
  function advance(now: number, reduced: boolean) {
    for (const [marker, start] of fading) {
      if (start === null) fading.set(marker, now);
      marker.portraitAlpha = reduced ? 1 : Math.min(1, (now - (start ?? now)) / 160);
      if (marker.portraitAlpha === 1) fading.delete(marker);
      paintAnchor?.(marker);
    }
    return fading.size > 0;
  }

  function request(marker: Marker, large = false, priority = false) {
    if (marker.kind !== "talent" || (marker.portrait && (!large || upgraded.has(marker)))) return;
    if (loading.has(marker) || loading.size >= 12) return;
    const finish = (tile: Portrait) => {
      loading.delete(marker);
      // Replacing a thumbnail with its larger crop must never restore the skeleton.
      if (!marker.portrait) {
        marker.portraitAlpha = 0;
        fading.set(marker, null);
      }
      marker.portrait = tile;
      if (marker.portraitAlpha !== 0) paintAnchor?.(marker);
      redraw();
    };
    if (!Object.hasOwn(files, marker.id)) {
      upgraded.add(marker);
      return finish(initials(marker.name, map));
    }
    const size = large ? 256 : 96;
    if (large) upgraded.add(marker);
    const image = new Image();
    loading.set(marker, image);
    image.decoding = "async";
    if (priority) image.fetchPriority = "high";
    image.onload = () => finish(preparePortrait(image, marker.color));
    image.onerror = () => {
      if (large && !marker.portrait) {
        loading.delete(marker);
        return request(marker);
      }
      finish(marker.portrait ?? initials(marker.name, map));
    };
    image.src = `/assets/talents/thumbs/${size}-${files[marker.id][size]}.webp`;
  }
  function destroy() {
    for (const image of loading.values()) {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
    }
    loading.clear();
    fading.clear();
  }
  return { request, advance, destroy };
}

export const pendingPortrait = (marker: Marker) => marker.kind === "talent" && (!marker.portrait || marker.portraitAlpha === 0);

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

// The build already cropped the photo. Keep its native resolution inside the rim.
function preparePortrait(image: HTMLImageElement, color: string) {
  const tile = document.createElement("canvas");
  const size = image.naturalWidth;
  tile.width = tile.height = Math.round(size * 1.6);
  const ctx = tile.getContext("2d")!;
  const center = tile.width / 2;
  const offset = center - size / 2;
  ctx.beginPath();
  ctx.arc(center, center, size / 2, 0, tau);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.05;
  ctx.shadowColor = color + "80";
  ctx.shadowBlur = size * 0.3;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.clip();
  ctx.drawImage(image, offset, offset);
  return tile;
}

export function drawTalent(ctx: CanvasRenderingContext2D, marker: Marker, x: number, y: number, r: number, map: Catalogue) {
  const alpha = marker.portrait ? marker.portraitAlpha ?? 1 : 0;
  const opacity = ctx.globalAlpha;
  if (alpha < 1) {
    if (alpha > 0) ctx.globalAlpha = opacity * (1 - alpha);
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
  }
  if (!marker.portrait || !alpha) return;
  if (alpha < 1) ctx.globalAlpha = opacity * alpha;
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
  if (alpha < 1) ctx.globalAlpha = opacity;
}
