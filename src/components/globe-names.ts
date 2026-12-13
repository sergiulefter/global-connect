import { clamp, type Point } from "./globe-map";
import type { Hit } from "./globe-ranks";

type Box = Hit & { text: string };
type LabelPoint = Pick<Point, "x" | "y"> & { id: string };
type TextTile = { canvas: HTMLCanvasElement; text: string; font: string; color: string; scale: number; width: number };
type Name = {
  box: Box; slot: number; anchor: LabelPoint; shift: number;
  shown: boolean; alpha: number; hot: boolean; active: boolean;
  extension?: { text: string; width: number; left: boolean };
  title?: TextTile; typeTile?: TextTile;
};

// Canvas can snap fillText to whole pixels. Rasterize once at the stage's
// pixel density so drawImage can interpolate the same glyphs as the Globe turns.
function paintText(
  ctx: CanvasRenderingContext2D, tile: TextTile | undefined, text: string, width: number,
  x: number, y: number, color: string, scale: number,
) {
  const font = ctx.font;
  if (!tile || tile.text !== text || tile.font !== font || tile.color !== color ||
      tile.scale !== scale || tile.width !== width) {
    const canvas = ctx.canvas.ownerDocument.createElement("canvas");
    canvas.width = Math.ceil((width + 4) * scale);
    canvas.height = Math.ceil(26 * scale);
    const ink = canvas.getContext("2d")!;
    ink.scale(scale, scale);
    ink.font = font;
    ink.textBaseline = "middle";
    ink.fillStyle = color;
    ink.fillText(text, 2, 13);
    tile = { canvas, text, font, color, scale, width };
  }
  const { canvas } = tile;
  ctx.drawImage(canvas, x - 2, y - 13, canvas.width / scale, canvas.height / scale);
  return tile;
}

export function createNames() {
  const names = new Map<string, Name>();
  // The text and its available width repeat across hundreds of camera frames.
  // Cache the fitted label, never its position or collision result.
  const labels = new Map<string, { text: string; width: number }>();
  function fit(ctx: CanvasRenderingContext2D, name: string, limit = Infinity) {
    const key = limit + ":" + name;
    const known = labels.get(key);
    if (known) return known;
    let text = name;
    let width = ctx.measureText(text).width;
    for (let end = name.length; width > limit && end > 1; end--) {
      text = name.slice(0, end - 1) + "…";
      width = ctx.measureText(text).width;
    }
    const label = { text, width };
    if (labels.size >= 1024) labels.clear();
    labels.set(key, label);
    return label;
  }
  let step = 1, moving = false;
  function begin(dt: number, instant: boolean) {
    step = instant ? 1 : Math.min(dt, 1 / 30) / 0.24;
    moving = false;
    for (const name of names.values()) name.shown = false;
  }

  function follow(points: Map<string, Point>) {
    for (const name of names.values()) {
      const point = points.get(name.anchor.id);
      if (!point) continue;
      name.box.x += point.x - name.anchor.x;
      name.box.y += point.y - name.anchor.y;
      name.anchor.x = point.x;
      name.anchor.y = point.y;
    }
  }

  // Results can slide along the current side. The portrait's own
  // projected movement is applied in full, so a drag never leaves names behind.
  function place(
    id: string, anchor: LabelPoint, slot: number, box: Box, slide: "x" | "y" | null,
    fits: (box: Box) => boolean, hits: Hit[], hot = false, active = false,
  ) {
    const old = names.get(id);
    const keep = old && step < 1;
    if (keep && old.slot !== slot) return false;
    const axis = slide ?? "x";
    const limit = axis === "x" ? Math.min(32, box.w * 0.3) : 10;
    const origin = box[axis];
    const shifted = (shift: number) => ({ ...box, [axis]: origin + shift });
    let shift = keep && slide ? old.shift : 0;
    if (!fits(shifted(shift))) {
      if (!keep || !slide) return false;
      let found = false;
      for (let d = 0; d < 2 * limit && !found; d += 2) {
        for (const direction of [-1, 1]) {
          let blocked = shift + direction * d;
          if (direction * blocked >= limit) continue;
          const next = clamp(blocked + direction * 2, -limit, limit);
          if (!fits(shifted(next))) continue;
          // Refine the coarse search so a slowly approaching neighbour
          // nudges the name by a fraction of a pixel instead of two at once.
          shift = next;
          while (Math.abs(shift - blocked) > 1 / 64) {
            const mid = (blocked + shift) / 2;
            if (fits(shifted(mid))) shift = mid;
            else blocked = mid;
          }
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    const next = shifted(shift);
    if (keep && slide) {
      const dx = old.box.x - next.x;
      const dy = old.box.y - next.y;
      // A displaced rank can jump even while the layout slot stays the same.
      if (Math.hypot(dx, dy) > 24) return false;
      const speed = step * 36;
      next.x += dx - clamp(dx, -speed, speed);
      next.y += dy - clamp(dy, -speed, speed);
      if (Math.max(Math.abs(dx), Math.abs(dy)) > speed) moving = true;
    }
    const alpha = Math.min(1, (old?.alpha ?? 0) + step);
    const point = { id: anchor.id, x: anchor.x, y: anchor.y };
    names.set(id, {
      box: next, slot, anchor: point, shift, shown: true, alpha, hot, active,
      title: old?.title, typeTile: old?.typeTile,
    });
    hits.push({ ...next, inactive: alpha < 0.25 });
    if (alpha < 1) moving = true;
    return true;
  }

  function paint(ctx: CanvasRenderingContext2D, ranked: boolean, white: string, background: string) {
    const scale = ctx.getTransform().a;
    // Keep outgoing text below the label taking its place.
    const entries = [...names].sort((a, b) => Number(a[1].shown) - Number(b[1].shown));
    for (const [id, name] of entries) {
      if (Boolean(name.box.rank) !== ranked) continue;
      if (!name.shown) {
        name.alpha = Math.max(0, name.alpha - step);
        if (step < 1) moving = true;
        if (!name.alpha) {
          names.delete(id);
          continue;
        }
      }
      const { x, y, w, h, text } = name.box;
      const extra = name.extension;
      const left = extra?.left ? x - extra.width : x;
      const lit = name.hot || name.active;
      ctx.globalAlpha = name.alpha;
      ctx.beginPath();
      ctx.roundRect(left, y, w + (extra?.width ?? 0), h, h / 2);
      ctx.fillStyle = lit ? white : ranked ? background : background + "ed";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = lit ? white : white + (ranked ? "55" : "35");
      ctx.stroke();
      const color = lit ? background : white;
      const inset = ranked ? 9 : 10;
      name.title = paintText(ctx, name.title, text, w - 2 * inset, x + inset, y + h / 2, color, scale);
      if (extra) {
        const start = extra.left ? left + inset : x + w - inset;
        name.typeTile = paintText(ctx, name.typeTile, extra.text, extra.width, start, y + h / 2, color, scale);
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    fit, resetMeasurements: () => labels.clear(),
    begin, follow, place, paint, clear: () => names.clear(),
    get: (id: string) => names.get(id), moving: () => moving, instant: () => step === 1,
  };
}

export type NamesLayout = ReturnType<typeof createNames>;
