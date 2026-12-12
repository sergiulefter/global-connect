import { clamp, type Point } from "./globe-map";
import type { Hit } from "./globe-ranks";

type Box = Hit & { text: string };
type LabelPoint = Pick<Point, "x" | "y"> & { id: string };
type Name = {
  box: Box; slot: number; anchor: LabelPoint; shift: number;
  shown: boolean; alpha: number; hot: boolean; active: boolean;
  extension?: { text: string; width: number; left: boolean };
};

export function createNames() {
  const names = new Map<string, Name>();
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

  // Small corrections slide along the current side. The portrait's own
  // projected movement is applied in full, so a drag never leaves names behind.
  function place(
    id: string, anchor: LabelPoint, slot: number, box: Box, horizontal: boolean,
    fits: (box: Box) => boolean, hits: Hit[], hot = false, active = false,
  ) {
    const old = names.get(id);
    const keep = old && step < 1;
    if (keep && old.slot !== slot) return false;
    const axis = horizontal ? "x" : "y";
    const limit = horizontal ? Math.min(32, box.w * 0.3) : 10;
    const origin = box[axis];
    const shifted = (shift: number) => ({ ...box, [axis]: origin + shift });
    let shift = keep ? old.shift : 0;
    if (!fits(shifted(shift))) {
      if (!keep) return false;
      let found = false;
      for (let d = 2; d <= 2 * limit && !found; d += 2) {
        for (const next of [shift - d, shift + d]) {
          if (Math.abs(next) > limit || !fits(shifted(next))) continue;
          shift = next;
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    const next = shifted(shift);
    if (keep) {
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
    names.set(id, { box: next, slot, anchor: point, shift, shown: true, alpha, hot, active });
    hits.push({ ...next, inactive: alpha < 0.25 });
    if (alpha < 1) moving = true;
    return true;
  }

  function paint(ctx: CanvasRenderingContext2D, ranked: boolean, white: string, background: string) {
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
      ctx.fillStyle = lit ? background : white;
      ctx.fillText(text, x + (ranked ? 9 : 10), y + h / 2);
      if (extra) ctx.fillText(extra.text, extra.left ? left + 10 : x + w - 10, y + h / 2);
    }
    ctx.globalAlpha = 1;
  }

  return {
    begin, follow, place, paint, clear: () => names.clear(),
    get: (id: string) => names.get(id), moving: () => moving, instant: () => step === 1,
  };
}

export type NamesLayout = ReturnType<typeof createNames>;
