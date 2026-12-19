import { clamp, mix, tau, type Catalogue, type GlobeEntry, type Marker, type Point, type Projection } from "./globe-map";
import { drawTalent, pendingPortrait } from "./globe-portraits";
import { arc } from "./globe-surface";
import type { NamesLayout } from "./globe-names";
import type { Visibility } from "./globe-visibility";

export type Hit = {
  x: number; y: number; w: number; h: number;
  marker?: Marker; rank?: string; inactive?: boolean; round?: boolean;
};
export function overlaps(a: Hit, b: Hit, gap = 3) {
  if (a.x >= b.x + b.w + gap || a.x + a.w + gap <= b.x || a.y >= b.y + b.h + gap || a.y + a.h + gap <= b.y) return false;
  // The empty corners of two portrait tiles can pass each other.
  if (!a.round || !b.round) return true;
  const dx = a.x - b.x + (a.w - b.w) / 2;
  const dy = a.y - b.y + (a.h - b.h) / 2;
  return dx * dx + dy * dy < ((a.w + b.w) / 2 + gap) ** 2;
}

// A Talent can belong to several Opportunities, but has just one point in the catalogue.
export function rankMembers(list: GlobeEntry[], active?: GlobeEntry) {
  const members = new Map<string, { rank: string; number: number; on: boolean }>();
  list.forEach((o, i) => {
    for (const { id } of o.project ? [o.project] : o.members) {
      if (!members.has(id) || o === active) members.set(id, { rank: o.id, number: i + 1, on: o === active });
    }
  });
  return members;
}

/** Radius of a marker that no answer or pointer emphasizes. */
export function catalogueRadius(m: Marker, z: number, view: Projection) {
  return (m.kind === "talent" ? 12 + m.size : m.size) * clamp(0.82 * view.perspective(z), 0.46, 1.4) * Math.sqrt(view.zoom);
}

type Highlight = Point & {
  marker: Marker; rank: string; number: number; on: boolean; r: number; origin: Point;
};

function place(m: Highlight, shown: Highlight[], hits: Hit[], view: Projection, detail: boolean) {
  const half = m.r + 6;
  // Resolve the minimum separation along the line between projected centres.
  // Keep the true endpoint for the links even when the portrait needs a leader.
  const gap = (b: Highlight) => m.r + b.r + 12;
  for (let pass = 0; pass < 32; pass++) {
    if (pass >= 8) {
      const angle = pass * 2.4;
      m.x = m.origin.x + half * Math.sqrt(pass) * Math.cos(angle);
      m.y = m.origin.y + half * Math.sqrt(pass) * Math.sin(angle);
    }
    m.x = clamp(m.x, half, view.width - half);
    m.y = clamp(m.y, half, view.height - (detail ? 45 : 1) - half);
    for (const b of hits) {
      if (!b.rank && b.x > 0 && overlaps(b, { x: m.x - half, y: m.y - half, w: 2 * half, h: 2 * half }, 0)) {
        m.x = b.x - half;
      }
    }
    const other = shown.find((b) => Math.hypot(m.x - b.x, m.y - b.y) < gap(b) - 0.1);
    if (!other) {
      hits.push({ x: m.x - half, y: m.y - half, w: 2 * half, h: 2 * half, rank: m.rank, inactive: pendingPortrait(m.marker) });
      shown.push(m);
      return;
    }
    if (pass >= 8) continue;
    const direction = Math.atan2(m.y - other.y, m.x - other.x) + pass * 0.42;
    m.x = other.x + gap(other) * Math.cos(direction);
    m.y = other.y + gap(other) * Math.sin(direction);
  }
}

function caption(ctx: CanvasRenderingContext2D, m: Highlight, hits: Hit[], view: Projection, names: NamesLayout, showRank: boolean) {
  const rank = showRank && m.number ? String(m.number).padStart(2, "0") : "";
  const gap = m.r + 10;
  const name = rank ? [rank, m.marker.name].join("  ") : m.marker.name;
  const id = "rank:" + m.marker.id;
  const previous = names.get(id);
  const options = [
    names.fit(ctx, name, 158), names.fit(ctx, name, 88), rank ? names.fit(ctx, rank) : names.fit(ctx, name, 56),
  ].flatMap(({ text, width }) => {
    const w = width + 18;
    const x = clamp(m.x - w / 2, 4, view.width - w - 4);
    const positions = [[x, m.y + gap], [x, m.y - gap - 28],
      [m.x + gap, m.y - 14], [m.x - gap - w, m.y - 14],
      [m.x - 12, m.y + gap], [m.x - w + 12, m.y + gap],
      [m.x - 12, m.y - gap - 28], [m.x - w + 12, m.y - gap - 28]];
    return positions.map(([x, y]) => ({ x, y, w, h: 28, rank: m.rank, text }));
  });
  const fits = (box: Hit, clearance = previous ? 1 : 3) => box.x >= 3 && box.x + box.w <= view.width - 3 &&
    box.y >= 2 && box.y + box.h <= view.height - 2 &&
    !hits.some((b) => overlaps(b, box, b.rank === m.rank ? Math.min(clearance, 3) : clearance));
  const keep = previous && !names.instant();
  // Only release a shortened name when a full one fits with room to spare.
  if (keep && previous.box.text !== options[0].text && previous.slot >= 8 &&
      options.slice(0, 8).some((box) => fits(box, 9))) return;
  const order = keep ? [previous.slot] : options.keys();
  const anchor = { ...m.origin, id: m.marker.id };
  for (const slot of order) {
    const side = slot % 8;
    if (names.place(id, anchor, slot, options[slot], side === 2 || side === 3 ? "y" : "x", fits, hits, false, m.on)) return;
  }
}

export function highlights(
  markers: Marker[], members: ReturnType<typeof rankMembers>, points: Map<string, Point>,
  view: Projection, hits: Hit[], detail: boolean,
) {
  const { width, height, zoom } = view;
  const shown: Highlight[] = [];
  const scale = Math.sqrt(zoom) * clamp(view.radius / zoom / 240, 0.78, 1);
  const candidates: Highlight[] = [];
  for (const marker of markers) {
    const member = members.get(marker.id);
    if (!member) continue;
    const origin = points.get(marker.id)!;
    const { x, y, z } = origin;
    if (x < 0 || y < 0 || x > width || y > height) continue;
    const r = marker.kind === "project" ? 7 : (15 + marker.size) * scale * clamp(0.94 + z * 0.32, 0.64, 1.24);
    candidates.push({ ...origin, ...member, origin, r, marker });
  }
  const priority = (m: Highlight) => m.z + (detail && (m.on || !m.number) ? 5 : 0);
  for (const m of candidates.sort((a, b) => priority(b) - priority(a))) place(m, shown, hits, view, detail);
  return shown;
}

export function ranks(
  ctx: CanvasRenderingContext2D, map: Catalogue, view: Projection, list: GlobeEntry[],
  active: GlobeEntry | undefined, detail: boolean, points: Map<string, Point>, hits: Hit[], progress: number, linked: Set<string>,
  visibility: Visibility, emphasis: number,
) {
  const { names } = visibility;
  const { width } = view;
  const title = { x: width / 2, y: 1, z: 1 };
  const members = rankMembers(list, active);
  if (detail && active) {
    for (const id of linked) {
      if (!members.get(id)?.on) members.set(id, { rank: active.id, number: 0, on: false });
    }
  }
  const shown = highlights(map.markers, members, points, view, hits, detail);
  // As the answer fades, each highlight returns to its own catalogue marker.
  const opacity = new Map<string, number>();
  for (const m of shown) {
    opacity.set(m.marker.id, visibility.show(m.marker.id, true, emphasis === 1));
    m.x = mix(m.origin.x, m.x, emphasis);
    m.y = mix(m.origin.y, m.y, emphasis);
    m.r = mix(catalogueRadius(m.marker, m.z, view), m.r, emphasis);
  }
  ctx.setLineDash([3, 5]);
  for (const m of shown) {
    if (!m.number) continue;
    const color = m.on ? m.marker.color : map.white;
    const alpha = m.on ? 1 : detail ? 0.1 : 0.36 + m.z * 0.14;
    arc(ctx, title, m.origin, color, progress * emphasis * alpha, m.on ? 2.2 : 1.1);
  }
  ctx.setLineDash([]);
  for (const m of shown) {
    if (m.x !== m.origin.x || m.y !== m.origin.y) arc(ctx, m.origin, m, map.white, 0.76 * emphasis, 1);
  }
  // Reserve ranks first and paint them last, above any departing catalogue markers.
  // Omit "01 / 02 / 03" prefixes for groups so the same group rank is not repeated across members.
  const showRank = !list.some((o) => !o.project && o.members.length > 1);
  for (const m of shown.toSorted((a, b) => Number(b.on) - Number(a.on))) {
    if (emphasis > 0.5 && !pendingPortrait(m.marker) && (!detail || m.on || !m.number)) caption(ctx, m, hits, view, names, showRank);
  }
  function paint() {
    names.paint(ctx, true, map.white, map.panel);
    for (const m of shown) {
      const strength = m.on || !m.number ? 1 : detail ? 0.28 : clamp(0.91 + m.z * 0.24, 0.7, 1);
      const alpha = opacity.get(m.marker.id)! * mix(clamp(view.clarity(m.z) * 1.2, 0.14, 1), strength, emphasis);
      ctx.globalAlpha = alpha;
      if (m.marker.kind === "project") {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(tau / 8);
        ctx.fillStyle = map.white;
        ctx.fillRect(-m.r, -m.r, m.r * 2, m.r * 2);
        ctx.restore();
        continue;
      }
      drawTalent(ctx, m.marker, m.x, m.y, m.r, map);
      if (pendingPortrait(m.marker)) continue;
      ctx.globalAlpha = alpha * emphasis;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + (m.marker.external ? 7 : 4), 0, Math.PI * 2);
      ctx.lineWidth = m.on ? 2.5 : 1;
      ctx.strokeStyle = m.on ? map.white : map.white + "aa";
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  return { members, shown, paint };
}

export function rankSelector(
  ctx: CanvasRenderingContext2D, map: Catalogue, { width, height }: Projection,
  list: GlobeEntry[], active: GlobeEntry | undefined, hits: Hit[], opacity: number,
) {
  ctx.globalAlpha = opacity;
  const slot = Math.min(50, (width - 100) / list.length);
  ctx.textAlign = "center";
  for (const [i, o] of list.entries()) {
    const x = width / 2 + (i - (list.length - 1) / 2) * slot;
    const y = height - 23;
    ctx.beginPath();
    ctx.arc(x, y, Math.min(17, slot / 2 - 2), 0, Math.PI * 2);
    ctx.fillStyle = active === o ? map.white : map.panel;
    ctx.fill();
    ctx.fillStyle = active === o ? map.stage : map.white;
    ctx.fillText(String(i + 1).padStart(2, "0"), x, y);
    hits.push({ x: x - slot / 2, y: y - 22, w: slot, h: 44, rank: o.id });
  }
  ctx.textAlign = "start";
  ctx.globalAlpha = 1;
}
