import { clamp, type Marker, type Projection } from "./globe-map";
import { cut, overlaps, type Hit } from "./globe-ranks";
import type { NamesLayout } from "./globe-names";

export type Visible = Marker & {
  priority: number; clarity: number; r: number; focus: boolean; box: Hit; shown: boolean; alpha: number;
};

export function catalogueLabels(
  ctx: CanvasRenderingContext2D, view: Projection, hits: Hit[], names: NamesLayout, explore: boolean,
) {
  const key = (m: Marker) => "label:" + m.id;
  const retained = (m: Marker) => !!names.get(key(m));

  function place(m: Visible, hot = false) {
    const id = key(m);
    const previous = names.get(id);
    const text = cut(ctx, m.name, hot ? view.width * 0.52 : 158);
    const w = ctx.measureText(text).width + 20;
    const h = 26;
    const gap = m.r + 9;
    const x = explore ? m.x - w / 2 : clamp(m.x - w / 2, 4, view.width - w - 4);
    const positions = [[x, m.y + gap]];
    let order = [0];
    if (!explore) {
      positions.push([m.x - gap - w, m.y - h / 2], [m.x + gap, m.y - h / 2], [x, m.y - h - gap]);
      order = previous && !names.instant() ? [previous.slot] : m.x < view.cx ? [0, 1, 2, 3] : [0, 2, 1, 3];
    }
    const padding = hot ? 0 : previous ? 2 : 5;
    const fits = (box: Hit) => box.x >= 3 && box.x + box.w <= view.width - 3 &&
      box.y >= 3 && box.y + box.h <= view.height - 3 &&
      !hits.some((b) => b.marker?.id !== m.id && overlaps(b, box, padding));

    for (const slot of order) {
      const [x, y] = positions[slot];
      const box = { x, y, w, h, marker: m, text };
      const slide = explore ? null : slot === 0 || slot === 3 ? "x" : "y";
      if (!names.place(id, m, slot, box, slide, fits, hits, hot)) continue;
      if (hot) {
        // Extend away from the portrait without shifting the name itself.
        const label = names.get(id)!;
        const placed = label.box;
        const left = slot === 1;
        const extra = left ? m.type + " · " : " · " + m.type;
        const width = ctx.measureText(extra).width;
        const expanded = { ...placed, x: placed.x - (left ? width : 0), w: placed.w + width };
        if (fits(expanded)) {
          label.extension = { text: extra, width, left };
          Object.assign(hits[hits.length - 1], expanded);
        }
      }
      return true;
    }
    return false;
  }
  return { place, retained };
}
