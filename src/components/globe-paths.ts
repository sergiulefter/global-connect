import type { Answer, Meta } from "@/shared/api";
import type { Query } from "@/shared/query";
import { mix, type Catalogue, type GlobeEntry, type Point, type Projection } from "./globe-map";

export type GlobeDive = { key: string; depth: number; towards?: string[] };

export type GlobeFocus = {
  glow?: [string, string][];
  named?: string[];
  dive: GlobeDive | null;
  turning: boolean;
};

/**
 * Derive Globe highlights, link glow, labels and camera framing from the current
 * Ask state. Uses only real catalogue Project → Talent links.
 */
export function globeFocus({
  meta,
  query,
  data,
  answerKey,
  busy,
  visibleFacts,
  visibleOpportunities,
}: {
  meta: Meta | null;
  query: Query | null;
  data: Answer | null;
  answerKey: string | null;
  busy: boolean;
  visibleFacts: { talentId: string; credits: { projectId: string }[] }[];
  visibleOpportunities: GlobeEntry[];
}): GlobeFocus {
  if (!meta) return { dive: null, turning: true };

  if (busy && !data) {
    if (query?.projectFacts) {
      if (query.projectFacts.kind === "recording") return { named: [query.projectFacts.projectId], dive: null, turning: false };
      const subjects = [query.projectFacts.talentId, ...(query.projectFacts.withTalentId ? [query.projectFacts.withTalentId] : [])];
      const set = new Set(subjects);
      const glow: [string, string][] = [];
      for (const p of meta.projects) {
        for (const id of p.talentIds) if (set.has(id)) glow.push([p.id, id]);
        if (glow.length >= 48) break;
      }
      return { glow: glow.length ? glow : undefined, named: subjects, dive: null, turning: false };
    }
    if (query?.anchorType === "talent" && query.anchorId) {
      const id = query.anchorId;
      const glow: [string, string][] = meta.projects
        .filter((p) => p.talentIds.includes(id))
        .slice(0, 48)
        .map((p) => [p.id, id]);
      return { glow: glow.length ? glow : undefined, named: [id], dive: null, turning: false };
    }
    if (query?.anchorType === "project" && query.anchorId) {
      const id = query.anchorId;
      const glow: [string, string][] = [];
      for (const p of meta.projects) {
        if (p.id !== id && p.parentId !== id) continue;
        for (const tid of p.talentIds) {
          glow.push([p.id, tid]);
          if (glow.length >= 48) break;
        }
        if (glow.length >= 48) break;
      }
      return { glow: glow.length ? glow : undefined, named: [id], dive: null, turning: false };
    }
    return { dive: null, turning: true };
  }

  if (data) {
    const req = data.query.projectFacts;
    if (data.projectFacts && req) {
      if (req.kind === "recording") {
        const ids = data.projectFacts.recording?.performers ?? [];
        return { named: [req.projectId, ...ids], glow: ids.map(id => [req.projectId, id]), dive: null, turning: false };
      }
      const subjects = [req.talentId, ...(req.withTalentId ? [req.withTalentId] : [])];
      const viaId = data.projectFacts.via?.talentId;
      const talentSet = new Set([...subjects, ...(viaId ? [viaId] : [])]);
      const projectIds = new Set([
        ...data.projectFacts.credits.map((c) => c.projectId),
        ...(data.projectFacts.via?.credits.map((c) => c.projectId) ?? []),
        ...(!data.projectFacts.credits.length ? data.projectFacts.lineups.map((c) => c.projectId) : []),
      ]);
      const glow: [string, string][] = [];
      for (const p of meta.projects) {
        if (!projectIds.has(p.id)) continue;
        for (const tid of p.talentIds) if (talentSet.has(tid)) glow.push([p.id, tid]);
      }
      const topProjects = data.projectFacts.credits.slice(0, 3).map((c) => c.projectId);
      const named = [...talentSet, ...topProjects];
      return {
        glow: glow.length ? glow : undefined,
        named,
        dive: answerKey ? { key: answerKey, depth: 1.75, towards: [...talentSet] } : null,
        turning: false,
      };
    }

    if (data.facts) {
      const talentIds = visibleFacts.map((r) => r.talentId);
      const byId = new Map(meta.projects.map((p) => [p.id, p]));
      const glow: [string, string][] = [];
      for (const row of visibleFacts) {
        for (const c of row.credits) {
          if (byId.get(c.projectId)?.talentIds.includes(row.talentId)) glow.push([c.projectId, row.talentId]);
        }
      }
      return {
        glow: glow.length ? glow : undefined,
        named: talentIds.length ? talentIds.slice(0, 5) : undefined,
        dive: answerKey && talentIds.length ? { key: answerKey, depth: 1.65, towards: talentIds.slice(0, 3) } : null,
        turning: false,
      };
    }

    if (visibleOpportunities.length > 0) {
      const topIds = [...new Set(
        visibleOpportunities.slice(0, 3).flatMap((o) => (o.project ? [o.project.id] : o.members.map((m) => m.id))),
      )];
      return {
        named: topIds.length ? topIds : undefined,
        dive: answerKey && topIds.length ? { key: answerKey, depth: 1.55, towards: topIds } : null,
        turning: false,
      };
    }

    return { dive: null, turning: false };
  }

  return { dive: null, turning: true };
}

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
  ctx: CanvasRenderingContext2D, map: Catalogue, view: Projection, points: Map<string, Point & { clarity: number }>,
  hover: string | undefined, active: GlobeEntry | undefined, detail: boolean,
  /** Project → Talent links lit from outside, as on the landing page. Even empty, the other links stay quiet. */
  glow?: [string, string][],
  /** Strength of the answer over the catalogue. */
  emphasis = 1,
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
  const branches: { from: Point; to: Point; lit: boolean; color: string; strength: number }[] = [];
  for (const [a, b] of map.links) {
    const from = points.get(a)!;
    const to = points.get(b)!;
    const lit = edges.get(a)?.has(b) || projects.has(a);
    if (lit) { linked.add(a); linked.add(b); }
    const depth = (from.clarity + to.clarity) / 2;
    // Inside the Globe, separate in-focus branches from distant crossings.
    const focus = depth * (1 - 0.55 * interior * (1 - depth));
    const intensity = lit ? 1 : detail ? 0.1 : hover || glow ? 0.24 : active ? mix(0.78, selected.has(b) ? 0.92 : 0.48, emphasis) : 0.78;
    const strength = intensity * (0.12 + 0.88 * focus);
    if (lit || strength >= 0.06) branches.push({ from, to, lit, color: map.colors.get(b)!, strength });
  }
  for (const { from, to, color, strength, lit } of branches.sort((a, b) => a.strength - b.strength)) {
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
