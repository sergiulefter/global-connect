import { clamp, mix, tau, type Catalogue, type GlobeAnswer, type Marker, type Point, type Projection } from "./globe-map";
import { drawTalent, pendingPortrait } from "./globe-portraits";
import { surface } from "./globe-surface";
import { network } from "./globe-paths";
import { catalogueRadius, overlaps, ranks, rankSelector, type Hit } from "./globe-ranks";
import { catalogueLabels, type Visible } from "./globe-labels";
import type { Visibility } from "./globe-visibility";

export type Frame = {
  map: Catalogue; dots: Point[]; answer: GlobeAnswer | null; activeId: string | null;
  hero: boolean; decorative?: boolean; landing?: boolean; progress: number; detail: boolean; hover: string | undefined; font: string;
  /** Project → Talent links lit from outside (the landing page). */
  glow?: [string, string][];
  /** Markers whose names always show, before any other (the landing page). */
  named?: string[];
  /** Strength of the answer over the catalogue, from 0 to 1. It fades behind the full-screen conversation. */
  emphasis: number;
  /** Opacity of the rank selector in detail. */
  selector: number;
};

export function draw(
  ctx: CanvasRenderingContext2D, view: Projection, frame: Frame, visibility: Visibility,
  requestPortrait: (marker: Marker, large: boolean) => void,
): Hit[] {
  const { map, dots, answer, activeId, detail, hover, font, emphasis, selector } = frame;
  const { width, height, zoom, project } = view;
  const list = answer?.opportunities ?? [];
  const active = list.find((o) => o.id === activeId);
  ctx.clearRect(0, 0, width, height);
  ctx.font = font;
  ctx.textBaseline = "middle";
  const hits: Hit[] = [];
  // The title still shows a Talent Anchor when the camera is past the Globe.
  if (answer?.anchor?.type === "talent") {
    const anchor = map.markers.find((m) => m.id === answer.anchor?.id);
    if (anchor) requestPortrait(anchor, true);
  }
  if (view.pastGlobe) {
    visibility.names.clear();
    if (detail && selector) rankSelector(ctx, map, view, list, active, hits, selector);
    return hits;
  }
  const points = new Map(map.markers.map((m) => [m.id, project(m)]));
  visibility.names.follow(points);
  surface(ctx, view, map, dots, list.length ? mix(1, detail ? 0.32 : 0.62, emphasis) : 1, frame.landing);
  const linked = network(ctx, map, view, points, detail ? undefined : hover, active, detail, frame.glow, emphasis);
  // Inside the Globe, a decorative Globe names what it shows, as Explore does.
  const quiet = frame.decorative && zoom < 1.2;

  if (!frame.decorative && (!frame.hero || width >= 1024)) {
    hits.push({ x: width - 78, y: height / 2 - 144, w: 78, h: 248 });
  }
  // Only the detail rank selector is painted inside the canvas; the landing page has none.
  if (detail && selector) hits.push({ x: 0, y: height - 44, w: width, h: 44 });
  const ranked = ranks(ctx, map, view, list, active, detail, points, hits, frame.progress, linked, visibility, emphasis);
  for (const m of ranked.shown) if (m.on) requestPortrait(m.marker, true);
  for (const m of ranked.shown) if (!m.on) requestPortrait(m.marker, true);
  const labels = catalogueLabels(ctx, view, hits, visibility.names, frame.hero);
  const visible: Visible[] = [];
  const named = new Set(emphasis > 0.5 ? frame.named : []);
  for (const m of map.markers) {
    if (ranked.members.has(m.id)) continue;
    const { x, y, z } = points.get(m.id)!;
    const important = m.id === hover || linked.has(m.id) || named.has(m.id);
    const clarity = view.clarity(z);
    const previous = visibility.get(m.id);
    if (!important && clarity < 0.055 && !previous) continue;
    const size = m.kind === "talent" ? 12 + m.size : m.size;
    const r = important ? size * 1.18 * Math.sqrt(zoom)
      : catalogueRadius(m, z, view) * (list.length ? mix(1, 0.82, emphasis) : 1);
    if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) continue;
    const half = Math.max(6, r + (m.external ? 5 : 1));
    const box = { x: x - half, y: y - half, w: half * 2, h: half * 2, marker: m, round: m.kind === "talent" };
    // A small depth advantage prevents near-ties swapping on every frame.
    const priority = (m.id === hover ? 100 : important ? 10 : 0) + clarity + 0.06 * z + (previous?.shown ? 0.12 : 0);
    visible.push({ ...m, x, y, z, r, focus: important, box, priority, clarity, shown: false, alpha: 0 });
  }
  visible.sort((a, b) => b.priority - a.priority);
  // Reserve the hovered name before laying out lower-priority markers.
  const hot = visible.find((m) => m.id === hover && !pendingPortrait(m));
  if (hot) labels.place(hot, true);
  // The portraits of the people the answer names keep their place: a Project name goes around them.
  for (const m of visible) {
    if (m.kind === "talent" && named.has(m.id) && !hits.some((b) => b.marker?.id !== m.id && overlaps(b, m.box, 0))) hits.push(m.box);
  }
  for (const m of visible) if (named.has(m.id) && m !== hot && !pendingPortrait(m)) labels.place(m, true);
  // In the landing credit preview, reserve the linked Project names
  // before unrelated portraits fill the space around each diamond.
  const credits = frame.landing && detail && !answer;
  if (credits) {
    for (const m of visible) {
      if (m.kind !== "project" || !linked.has(m.id) || hits.some((b) => overlaps(b, m.box, 0))) continue;
      labels.place(m);
    }
  }
  const reserve = (m: Visible) => {
    const kept = visibility.get(m.id)?.shown;
    const gap = kept || m.focus ? 0 : 3;
    m.shown = (m.focus || m.clarity >= (kept ? 0.055 : 0.075)) &&
      !hits.some((b) => b.marker?.id !== m.id && overlaps(b, m.box, gap));
    m.alpha = visibility.show(m.id, m.shown, m === hot);
    if (m.shown) {
      // The box points to the catalogue entry, not its temporary projection.
      if (m.kind === "talent" && m.box.marker) requestPortrait(m.box.marker, m.focus || zoom >= 1.5);
      m.box.inactive = m.alpha < 0.25 || pendingPortrait(m);
      hits.push(m.box);
    }
  };
  // In Explore, reserve the space beneath visible portraits before a
  // passing marker can take it. Focused markers always get first choice.
  const portraits: Visible[] = [], primary: Visible[] = [], projects: Visible[] = [];
  for (const m of visible) {
    if (frame.hero && (m.focus || (m.kind === "talent" && labels.retained(m)))) portraits.push(m);
    else if (!m.focus && m.kind === "project") projects.push(m);
    else primary.push(m);
  }
  // Keep the decorative catalogue quiet around the Composer.
  let budget = quiet ? (width < 768 || list.length ? 0 : 3) : detail ? 0 : Math.round((list.length ? 0 : 8) + (zoom - 1) * 9);
  for (const group of [portraits, primary, projects]) {
    if (group === projects) budget = zoom >= 1.2 ? Math.min(budget, 4) : 0;
    for (const m of group) reserve(m);
    if (credits) continue;
    group.sort((a, b) => Number(!!labels.retained(b)) - Number(!!labels.retained(a)));
    for (const m of group) {
      if (m === hot || named.has(m.id) || pendingPortrait(m)) continue;
      if (quiet && (m.kind !== "talent" || Math.abs(m.y - view.cy) < height * 0.22)) continue;
      const wanted = m.focus || (budget > 0 && m.clarity >= (labels.retained(m) ? 0.58 : 0.66));
      if (m.shown && wanted && labels.place(m) && !m.focus) budget--;
    }
  }

  // Paint exiting markers below the names and portraits taking their place.
  const paint = (m: Visible) => {
    const { x, y, r, color, kind, clarity } = m;
    const base = credits ? 0.25 : hover || frame.glow?.length ? 0.48 : frame.named?.length ? mix(1, 0.48, emphasis) : 1;
    const strength = list.length ? mix(base, detail ? 0.13 : 0.46, emphasis) : base;
    ctx.globalAlpha = m.alpha * (m.focus ? 1 : strength * clamp(clarity * 1.2, 0.14, 1));
    if (kind === "talent") drawTalent(ctx, m, x, y, r, map);
    else if (kind === "project") {
      const light = m.focus ? 1 : clamp((clarity - 0.7) / 0.2, 0, 1);
      const opacity = ctx.globalAlpha;
      if (light < 1) {
        ctx.globalAlpha = opacity * (1 - light);
        ctx.drawImage(projectTile(color, map.panel, false), x - r * 4, y - r * 4, r * 8, r * 8);
      }
      if (light > 0) {
        ctx.globalAlpha = opacity * light;
        ctx.drawImage(projectTile(color, map.panel, true), x - r * 4, y - r * 4, r * 8, r * 8);
      }
    } else {
      ctx.strokeStyle = color;
      ctx.fillStyle = m.focus ? color : map.panel;
      ctx.lineWidth = 2;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    }
  };
  visible.reverse();
  for (const m of visible) if (m.alpha && !m.shown) paint(m);
  visibility.names.paint(ctx, false, map.white, map.stage);
  for (const m of visible) if (m.alpha && m.shown) paint(m);
  ctx.globalAlpha = 1;
  ranked.paint();
  if (detail && selector) rankSelector(ctx, map, view, list, active, hits, selector);
  return hits.filter((h) => !h.inactive && (h.marker || h.rank));
}


// Blurring every Project on every frame is especially expensive during zoom.
const tiles = new Map<string, HTMLCanvasElement>();
function projectTile(color: string, panel: string, lit: boolean) {
  const fill = lit ? color : panel;
  const key = color + fill;
  const existing = tiles.get(key);
  if (existing) return existing;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const ctx = tile.getContext("2d")!;
  ctx.translate(64, 64);
  ctx.rotate(tau / 8);
  ctx.shadowColor = color + "99";
  ctx.shadowBlur = 32;
  ctx.strokeStyle = color;
  ctx.fillStyle = fill;
  ctx.lineWidth = 4;
  ctx.fillRect(-16, -16, 32, 32);
  ctx.strokeRect(-16, -16, 32, 32);
  tiles.set(key, tile);
  return tile;
}
