import type { Catalogue, GlobeEntry, Point, Projection } from "./globe-map";

// Project IDs alone would light up unrelated participants in card detail.
export function connectionEdges(active?: GlobeEntry) {
  const edges = new Map<string, Set<string>>();
  for (const path of active?.connectionPaths ?? []) {
    if (!path.distance) continue;
    const ids = [path.fromId, ...(path.viaTalentId ? [path.viaTalentId] : []), path.toId];
    path.projectIds.forEach((project, i) => {
      const pair = edges.get(project) ?? new Set<string>();
      pair.add(ids[i]).add(ids[i + 1]);
      edges.set(project, pair);
    });
  }
  return edges;
}

export function network(
  ctx: CanvasRenderingContext2D, map: Catalogue, view: Projection, points: Map<string, Point>,
  hover: string | undefined, active: GlobeEntry | undefined, detail: boolean,
  /** Project → Talent links lit from outside, as on the landing page. Even empty, the other links stay quiet. */
  glow?: [string, string][],
) {
  const edges = connectionEdges(detail ? active : undefined);
  for (const [project, talent] of glow ?? []) edges.set(project, (edges.get(project) ?? new Set<string>()).add(talent));
  const projects = new Set<string>();
  const linked = new Set<string>();
  const selected = new Set(active?.members.map((m) => m.id));
  const { width, height, interior } = view;
  // Keep the remaining branches legible as the camera travels past the centre.
  const magnification = Math.min(3, view.zoom - 1);
  const opacity = 0.35 + 0.09 * interior + 0.09 * magnification;
  const weight = 0.96 + 0.18 * interior + 0.63 * magnification;
  if (hover) {
    for (const [a, b] of map.links) if (hover === a || hover === b) projects.add(a);
  }
  // Draw the brightest branches last. Each fan converges towards its Project.
  const branches = map.links.map(([a, b]) => {
    const from = points.get(a)!;
    const to = points.get(b)!;
    const lit = edges.get(a)?.has(b) || projects.has(a);
    if (lit) { linked.add(a); linked.add(b); }
    const depth = (view.clarity(from.z) + view.clarity(to.z)) / 2;
    // Inside the Globe, separate in-focus branches from distant crossings.
    const focus = depth * (1 - 0.55 * interior * (1 - depth));
    const intensity = lit ? 1 : detail ? 0.1 : hover || glow ? 0.24 : selected.has(b) ? 0.92 : active ? 0.48 : 0.78;
    return { from, to, lit, color: map.colors.get(b)!, strength: intensity * (0.12 + 0.88 * focus) };
  });
  for (const { from, to, color, strength, lit } of branches.sort((a, b) => a.strength - b.strength)) {
    if (!lit && strength < 0.06) continue;
    const dx = to.x - from.x, dy = to.y - from.y;
    const bend = 0.12 * (to.z - from.z);
    const x1 = from.x + dx * 0.34 + dy * bend, y1 = from.y + dy * 0.34 - dx * bend;
    const x2 = to.x - dx * 0.38 + dy * 0.08, y2 = to.y - dy * 0.38 - dx * 0.08;
    // The entire curve lies inside the bounds of its control points.
    if (Math.max(from.x, x1, x2, to.x) < -2 || Math.min(from.x, x1, x2, to.x) > width + 2 ||
        Math.max(from.y, y1, y2, to.y) < -2 || Math.min(from.y, y1, y2, to.y) > height + 2) continue;
    if (lit) {
      const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
      gradient.addColorStop(0, map.white);
      gradient.addColorStop(0.55, color);
      ctx.strokeStyle = gradient;
    } else {
      ctx.strokeStyle = color;
    }
    ctx.globalAlpha = view.visibility * (lit ? 0.9 : opacity * strength);
    ctx.lineWidth = lit ? 1.8 + 0.6 * interior : 0.5 + strength * weight;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.bezierCurveTo(x1, y1, x2, y2, to.x, to.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return linked;
}
