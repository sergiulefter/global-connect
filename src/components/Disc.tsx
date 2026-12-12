"use client";

/*
  The Disc (docs/02-ui/disc.md): the answer placed on a tilted disc.
  Sector = Division, ring = place in the list, centre = the Anchor, rim = the
  rest of the catalogue. 2.5D: the plane is projected in code, spheres stay
  upright. Drawn into one SVG from an animation loop; all colours come from
  the theme. Everything here is also in the cards or the detail panel.
*/
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import type { Answer, Meta, Opportunity } from "@/app/ask-fixture";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { Button } from "./Button";
import { divisionValue, themeValue } from "./division";
import { memberNames } from "./OpportunityCard";

/* Starting values (disc.md), tuned here: rings moved out so three spheres fit on the first ring. */
const P = 1200;
const RINGS = [0.42, 0.64, 0.86];
const CATALOGUE_BAND = 0.97;
const GAP_RINGS = 40;
const GAP_SECTOR = 4;
const MARGIN = { top: 92, bottom: 150, side: 24 };
const BASE_R = 18;
const ANCHOR_R = 25;
const LIFT = 42;
const LIFT_ACTIVE = 54;

const rad = (d: number) => (d * Math.PI) / 180;
const pol = (r: number, deg: number): [number, number] => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
const ease = (x: number) => 1 - Math.pow(1 - x, 3);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** A sector name at the back is raised above the lifted spheres in front of it. */
function backLift(midDeg: number, T: number): number {
  return Math.max(0, Math.sin(rad(midDeg))) * (LIFT_ACTIVE + BASE_R * 1.3) * Math.sin(T);
}

function sphereRadius(reach: number | null): number {
  if (!reach) return BASE_R * 0.8;
  const l = Math.min(7, Math.max(4, Math.log10(reach)));
  return BASE_R * (0.8 + ((l - 4) / 3) * 0.5);
}

function initials(name: string): string {
  return name
    .replace(/\(.*\)/, "")
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

interface Camera {
  T: number;
  yaw: number;
  baseT: number;
  /** The turn that brings the active sector to the front; parallax adds to it. */
  turn: number;
  turnTarget: number;
  targetYaw: number;
  targetTilt: number;
}

/** The yaw that brings a plane angle to the front (-90°), by the shortest way from `from`. */
function yawToFront(midDeg: number, from: number): number {
  let target = rad(-90 - midDeg);
  while (target - from > Math.PI) target -= 2 * Math.PI;
  while (target - from < -Math.PI) target += 2 * Math.PI;
  return target;
}
interface Geo {
  cx: number;
  cy: number;
  R: number;
  w: number;
  h: number;
}

function project(px: number, py: number, h: number, T: number, yaw: number, cx: number, cy: number) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const x = px * c - py * s;
  const y = px * s + py * c;
  const y3 = y * Math.cos(T) + h * Math.sin(T);
  const z3 = -y * Math.sin(T) + h * Math.cos(T);
  const k = P / (P - z3);
  return { x: cx + x * k, y: cy - y3 * k, s: k, z: z3 };
}

interface Sector {
  div: number;
  start: number;
  end: number;
  mid: number;
  width: number;
}

function sectors(count: number): Sector[] {
  const avail = 360 - GAP_RINGS - GAP_SECTOR * Math.max(0, count - 1);
  const w = avail / Math.max(1, count);
  // the gap for the ring names sits at the back at yaw 0; the camera turns the rest
  let a = 90 + GAP_RINGS / 2;
  return Array.from({ length: count }, (_, div) => {
    const s = { div, start: a, end: a + w, mid: a + w / 2, width: w };
    a += w + GAP_SECTOR;
    return s;
  });
}

interface Item {
  kind: "ans" | "cat";
  id: string;
  name: string;
  type: string;
  div: number;
  ext: boolean;
  px: number;
  py: number;
  r: number;
  place: number;
}

interface Layout {
  secs: Sector[];
  items: Item[];
  best: Map<string, number>;
}

function layoutDisc(meta: Meta, answer: Answer | null, geo: Geo, baseT: number): Layout {
  const secs = sectors(meta.divisions.length);
  const R = geo.R;
  const divOf = new Map(meta.divisions.map((d, i) => [d.id, i]));
  const best = new Map<string, number>();
  const reach = new Map<string, number | null>();
  answer?.opportunities.forEach((o, i) =>
    o.members.forEach((m) => {
      if (!best.has(m.id)) best.set(m.id, i);
      reach.set(m.id, m.reach);
    }),
  );
  const anchorTalent = answer?.anchor?.type === "talent" ? answer.anchor.id : null;
  const items: Item[] = [];
  const talentById = new Map(meta.talents.map((t) => [t.id, t]));

  // the answer: one sphere per Talent, in its Division's sector, on the ring of its best place
  const groups = new Map<string, { id: string; place: number }[]>();
  for (const [id, place] of best) {
    if (id === anchorTalent) continue;
    const t = talentById.get(id);
    if (!t) continue;
    const ring = place < 3 ? 0 : place < 6 ? 1 : 2;
    const key = `${divOf.get(t.divisionId) ?? 0}|${ring}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ id, place });
  }
  for (const [key, g] of groups) {
    const [div, ring] = key.split("|").map(Number);
    g.sort((a, b) => a.place - b.place);
    const sec = secs[div] ?? secs[0];
    const rr = RINGS[ring] * R;
    const n = g.length;
    const spread = Math.min(108, sec.width - 8);
    let step = n > 1 ? Math.min(40, spread / (n - 1)) : 0;
    const offset = (k: number) => (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step);
    let stagger = 0;
    // spheres must not touch with the sector at the front and at the back of the turning disc
    const fitsAt = (yaw: number) => {
      const pts = g
        .map((e, k) => {
          const radius = rr + (k % 2 ? stagger : 0);
          const [px, py] = pol(radius, sec.mid + offset(k));
          const p = project(px, py, LIFT, baseT, yaw, 0, 0);
          return { a: offset(k), x: p.x, y: p.y, r: sphereRadius(reach.get(e.id) ?? null) * p.s };
        })
        .sort((a, b) => a.a - b.a);
      for (let i = 1; i < pts.length; i++)
        if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) < pts[i].r + pts[i - 1].r + 10) return false;
      return true;
    };
    const fits = () => fitsAt(rad(-90 - sec.mid)) && fitsAt(rad(90 - sec.mid));
    for (let it = 0; it < 80 && n > 1 && !fits(); it++) {
      step += 2;
      // when the ring runs out of sector, the spheres take two rows of the ring
      if (Math.ceil((n - 1) / 2) * step > sec.width / 2 - 6) {
        step -= 2;
        stagger = Math.min(0.1 * R, stagger + 0.02 * R);
        if (stagger >= 0.1 * R) break;
      }
    }
    g.forEach((e, k) => {
      const t = talentById.get(e.id)!;
      const [px, py] = pol(rr + (k % 2 ? stagger : 0), sec.mid + offset(k));
      items.push({ kind: "ans", id: e.id, name: t.name, type: t.type, div, ext: t.isExternal, px, py, r: sphereRadius(reach.get(e.id) ?? null), place: e.place });
    });
  }

  // the rim: everyone else, small and dim, in their Division's sector
  for (const sec of secs) {
    const rest = meta.talents
      .filter((t) => divOf.get(t.divisionId) === sec.div && !best.has(t.id) && t.id !== anchorTalent)
      .sort((a, b) => a.name.localeCompare(b.name));
    const n = rest.length;
    const spread = Math.min(112, sec.width - 8);
    const gap = n > 1 ? Math.min(18, spread / (n - 1)) : 0;
    rest.forEach((t, k) => {
      const [px, py] = pol(CATALOGUE_BAND * R, sec.mid + (k - (n - 1) / 2) * gap);
      items.push({ kind: "cat", id: t.id, name: t.name, type: t.type, div: sec.div, ext: t.isExternal, px, py, r: 5, place: 99 });
    });
  }
  return { secs, items, best };
}

function fit(w: number, h: number): { geo: Geo; baseT: number } {
  const uw = w - 2 * MARGIN.side;
  const uh = h - MARGIN.top - MARGIN.bottom;
  const ratio = uh / Math.max(1, uw);
  const k = Math.min(1, Math.max(0, (ratio - 0.6) / 0.4));
  const baseT = rad(54 - 16 * k);
  const bb = (R: number) => {
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    const add = (x: number, y: number, ex = 0, ey = 0) => {
      x0 = Math.min(x0, x - ex);
      x1 = Math.max(x1, x + ex);
      y0 = Math.min(y0, y - ey);
      y1 = Math.max(y1, y + ey);
    };
    for (let d = 0; d < 360; d += 6) {
      const [px, py] = pol(R + 16, d);
      const p = project(px, py, 0, baseT, 0, 0, 0);
      add(p.x, p.y);
    }
    // the camera turns, so a sector name may stand at any angle
    for (let d = 0; d < 360; d += 15) {
      const [px, py] = pol(R + 30, d);
      const p = project(px, py, 0, baseT, 0, 0, 0);
      add(p.x, p.y - backLift(d, baseT), Math.abs(Math.cos(rad(d))) > 0.3 ? 150 : 80, 12);
    }
    const b = project(0, RINGS[2] * R, LIFT_ACTIVE, baseT, 0, 0, 0);
    add(b.x, b.y, 30 * b.s, 30 * b.s + 24);
    return { x0, x1, y0, y1 };
  };
  let lo = 60;
  let hi = 900;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    const b = bb(m);
    if (b.x1 - b.x0 <= uw && b.y1 - b.y0 <= uh) lo = m;
    else hi = m;
  }
  const b = bb(lo);
  return {
    geo: { R: lo, w, h, cx: MARGIN.side + (uw - (b.x1 - b.x0)) / 2 - b.x0, cy: MARGIN.top + (uh - (b.y1 - b.y0)) / 2 - b.y0 },
    baseT,
  };
}

interface Props {
  meta: Meta;
  answer: Answer | null;
  activeId: string | null;
  /** The Opportunity whose sector the camera turns to: opened, else pinned, else the first. */
  turnToId: string | null;
  detailOpen: boolean;
  pinned: Opportunity | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
  onOpen: (id: string) => void;
  t: Translate;
  names: Names;
}

export function Disc(props: Props) {
  const { meta, answer, activeId, pinned, detailOpen, t, names, onPin, onOpen } = props;
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef(props);
  const size = useRef<{ w: number; h: number } | null>(null);

  useEffect(() => {
    live.current = props;
  });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      size.current = { w: e.contentRect.width, h: e.contentRect.height };
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the drawing loop
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    let geo: Geo = { cx: 0, cy: 0, R: 0, w: 0, h: 0 };
    let baseT = rad(54);
    const cam: Camera = { T: baseT, yaw: 0, baseT, turn: 0, turnTarget: 0, targetYaw: 0, targetTilt: 0 };
    let fittedFor = "";
    let firstFit = true;
    const colours = meta.divisions.map((_, i) => divisionValue(i));
    const c = {
      stage: themeValue("--color-stage"),
      panel: themeValue("--color-panel"),
      raised: themeValue("--color-raised"),
      text: themeValue("--color-text"),
      muted: themeValue("--color-text-muted"),
      subtle: themeValue("--color-text-subtle"),
      line: themeValue("--color-line"),
      lineStrong: themeValue("--color-line-strong"),
    };
    const font = getComputedStyle(document.body).fontFamily;
    const ctx = document.createElement("canvas").getContext("2d")!;
    const widths = new Map<string, number>();
    const tw = (s: string, weight: number, size: number) => {
      const k = `${weight}|${size}|${s}`;
      if (!widths.has(k)) {
        ctx.font = `${weight} ${size}px ${font}`;
        widths.set(k, ctx.measureText(s).width);
      }
      return widths.get(k)!;
    };

    let layout: Layout = { secs: [], items: [], best: new Map() };
    let lastAnswer: Answer | null | undefined = undefined;
    let lastTurnId: string | null | undefined = undefined;
    let answerT = performance.now();
    let hoverCat: string | null = null;
    let hits: { kind: "ans" | "cat"; id: string; x: number; y: number; r: number; z: number }[] = [];
    let last = performance.now();
    let raf = 0;

    const defs = `<defs>${colours
      .map(
        (col, i) => `<radialGradient id="dg${i}" cx="38%" cy="32%" r="70%" fx="34%" fy="28%">
<stop offset="0%" style="stop-color:color-mix(in srgb,${col} 55%,${c.text})"/>
<stop offset="26%" style="stop-color:${col}"/>
<stop offset="74%" style="stop-color:color-mix(in srgb,${col} 62%,${c.stage})"/>
<stop offset="100%" style="stop-color:color-mix(in srgb,${col} 38%,${c.stage})"/></radialGradient>
<radialGradient id="dp${i}"><stop offset="0%" stop-color="${col}" stop-opacity=".42"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient>`,
      )
      .join("")}
<radialGradient id="dgN" cx="38%" cy="32%" r="70%" fx="34%" fy="28%"><stop offset="0%" stop-color="${c.text}"/><stop offset="35%" stop-color="${c.subtle}"/><stop offset="100%" stop-color="${c.raised}"/></radialGradient>
<radialGradient id="dhl"><stop offset="0%" stop-color="${c.text}" stop-opacity=".7"/><stop offset="100%" stop-color="${c.text}" stop-opacity="0"/></radialGradient>
<radialGradient id="dsh"><stop offset="0%" stop-color="${c.stage}" stop-opacity=".8"/><stop offset="100%" stop-color="${c.stage}" stop-opacity="0"/></radialGradient>
<radialGradient id="dfill"><stop offset="0%" stop-color="${c.text}" stop-opacity=".05"/><stop offset="100%" stop-color="${c.text}" stop-opacity=".012"/></radialGradient>
<filter id="dglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>
</defs>`;

    const proj = (px: number, py: number, h: number) => project(px, py, h, cam.T, cam.yaw, geo.cx, geo.cy);
    const poly = (r: number, a0: number, a1: number, step = 2) => {
      const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step));
      const pts: string[] = [];
      for (let i = 0; i <= n; i++) {
        const [px, py] = pol(r, a0 + ((a1 - a0) * i) / n);
        const p = proj(px, py, 0);
        pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      }
      return pts.join(" ");
    };

    const frame = (now: number) => {
      const p = live.current;
      const sz = size.current;
      if (!sz || sz.w < 200) {
        raf = requestAnimationFrame(frame);
        return;
      }
      // the stage changes size (first answer, window): fit again, keep everything else
      const sizeKey = `${Math.round(sz.w)}x${Math.round(sz.h)}`;
      if (sizeKey !== fittedFor) {
        fittedFor = sizeKey;
        const f = fit(sz.w, sz.h);
        geo = f.geo;
        baseT = f.baseT;
        cam.baseT = baseT;
        if (firstFit) cam.T = baseT;
        firstFit = false;
        layout = layoutDisc(meta, p.answer, geo, baseT);
      }
      if (p.answer !== lastAnswer) {
        lastAnswer = p.answer;
        layout = layoutDisc(meta, p.answer, geo, baseT);
        answerT = now;
      }
      // camera turn: the sector of the opened, pinned or first Opportunity comes to the front
      if (p.turnToId !== lastTurnId) {
        lastTurnId = p.turnToId;
        const o = p.answer?.opportunities.find((x) => x.id === p.turnToId);
        const div = o ? meta.divisions.findIndex((d) => d.id === o.members[0].divisionId) : -1;
        const sec = layout.secs[div];
        if (sec) {
          cam.turnTarget = yawToFront(sec.mid, cam.turn);
          if (reduce) cam.turn = cam.turnTarget;
        }
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduce) {
        cam.turn += (cam.turnTarget - cam.turn) * (1 - Math.exp(-3.2 * dt));
        const k = 1 - Math.exp(-7 * dt);
        cam.yaw += (cam.turn + cam.targetYaw - cam.yaw) * k;
        cam.T += (cam.baseT + cam.targetTilt - cam.T) * k;
      } else {
        cam.yaw = cam.turn;
      }
      const ts = now / 1000;
      const R = geo.R;
      const ans = p.answer;
      const act = ans?.opportunities.find((o) => o.id === p.activeId) ?? null;
      const actIds = new Set(act?.members.map((m) => m.id) ?? []);
      const actDiv = act ? meta.divisions.findIndex((d) => d.id === act.members[0].divisionId) : -1;
      const prog = reduce ? 1 : Math.min(1, (now - answerT) / 600);
      const pe = ease(prog);
      const pathProg = reduce ? 1 : Math.min(1, Math.max(0, (now - answerT - 780) / 600));
      const out: string[] = [defs];
      const centre = proj(0, 0, 0);

      // disc, ambient sweep, rings broken at the front gap, ring names
      out.push(`<polygon points="${poly(R, 0, 360)}" fill="url(#dfill)" stroke="${c.lineStrong}" stroke-width="1"/>`);
      if (!reduce) {
        const a0 = ((ts / 24) * 360) % 360;
        for (let i = 0; i < 10; i++) {
          const s = a0 - i * 3;
          out.push(`<polygon points="${centre.x},${centre.y} ${poly(R * 0.98, s - 3, s, 1)}" fill="${c.text}" opacity="${(0.022 * (1 - i / 10)).toFixed(4)}"/>`);
        }
      }
      const g0 = 90 - GAP_RINGS / 2 + 5;
      const g1 = 90 + GAP_RINGS / 2 - 5;
      RINGS.forEach((f) => out.push(`<polyline points="${poly(R * f, g1, g0 + 360)}" fill="none" stroke="${c.line}" stroke-width="1"/>`));
      [t("disc.ring1"), t("disc.ring2"), t("disc.ring3")].forEach((s, i) => {
        const [px, py] = pol(R * RINGS[i], 90);
        const q = proj(px, py, 0);
        out.push(`<text x="${q.x}" y="${q.y + 4}" text-anchor="middle" font-size="12" fill="${c.subtle}" style="font-variant-numeric:tabular-nums">${esc(s)}</text>`);
      });

      // sectors: edges, rim arc in the Division colour, name outside the rim
      const obstacles: { x0: number; x1: number; y0: number; y1: number }[] = [];
      for (const s of layout.secs) {
        const lit = s.div === actDiv;
        const col = colours[s.div];
        if (lit) out.push(`<polygon points="${centre.x},${centre.y} ${poly(R, s.start, s.end)}" fill="${col}" opacity=".05"/>`);
        for (const a of [s.start, s.end]) {
          const [x1, y1] = pol(R * 0.22, a);
          const [x2, y2] = pol(R, a);
          const p1 = proj(x1, y1, 0);
          const p2 = proj(x2, y2, 0);
          out.push(`<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${c.line}"/>`);
        }
        const arc = poly(R + 6, s.start + 1, s.end - 1);
        if (lit) out.push(`<polyline points="${arc}" fill="none" stroke="${col}" stroke-width="5" opacity=".55" filter="url(#dglow)"/>`);
        out.push(`<polyline points="${arc}" fill="none" stroke="${col}" stroke-width="${lit ? 2.5 : 1.5}" opacity="${lit ? 1 : 0.45}" stroke-linecap="round"/>`);
        const [px, py] = pol(R + 30, s.mid);
        const q0 = proj(px, py, 0);
        const seen = s.mid + (cam.yaw * 180) / Math.PI;
        const q = { x: q0.x, y: q0.y - backLift(seen, cam.T) };
        const cs = Math.cos(rad(seen));
        const anchor = cs > 0.25 ? "start" : cs < -0.25 ? "end" : "middle";
        const label = meta.divisions[s.div].name;
        const w = tw(label, 500, 13);
        const x0 = anchor === "start" ? q.x : anchor === "end" ? q.x - w : q.x - w / 2;
        obstacles.push({ x0, x1: x0 + w, y0: q.y - 10, y1: q.y + 8 });
        out.push(`<text x="${q.x}" y="${q.y + 4}" text-anchor="${anchor}" font-size="13" font-weight="500" fill="${lit ? c.text : c.muted}">${esc(label)}</text>`);
      }

      // spheres
      const viaIds = new Set<string>();
      act?.connectionPaths.forEach((cp) => {
        if (cp.viaTalentId) viaIds.add(cp.viaTalentId);
        if (!layout.best.has(cp.toId)) viaIds.add(cp.toId);
      });
      const spheres = layout.items.map((it, idx) => {
        let { px, py } = it;
        let h = it.kind === "cat" ? 8 : LIFT;
        const isAct = actIds.has(it.id);
        if (it.kind === "ans") {
          px *= pe;
          py *= pe;
          h = isAct ? LIFT_ACTIVE : LIFT;
          if (!reduce) h += 2 * Math.sin((ts * 2 * Math.PI) / 3.2 + idx);
        }
        const via = viaIds.has(it.id);
        const hov = hoverCat === it.id;
        const r = it.kind === "cat" && (hov || via) ? 11 : it.r;
        const ground = proj(px, py, 0);
        const top = proj(px, py, h);
        return { it, ground, top, R: r * top.s, isAct, via, hov };
      });
      const anchorTalent = ans?.anchor?.type === "talent" ? meta.talents.find((x) => x.id === ans.anchor!.id) : null;
      const centreTop = proj(0, 0, LIFT);
      const centreSphere = {
        top: centreTop,
        ground: centre,
        R: ANCHOR_R * centreTop.s,
        label: ans?.anchor?.name ?? (ans ? t("disc.question") : ""),
        ini: ans?.anchor ? initials(ans.anchor.name) : "",
        div: anchorTalent ? meta.divisions.findIndex((d) => d.id === anchorTalent.divisionId) : -1,
      };

      // light pools and shadows on the plane
      for (const sp of spheres) {
        if (!sp.isAct) continue;
        const rx = sp.R * 3.2;
        const ry = rx * Math.cos(cam.T) * 0.9;
        const br = reduce ? 1 : 0.85 + 0.15 * Math.sin((ts * 2 * Math.PI) / 2.4);
        out.push(`<ellipse cx="${sp.ground.x}" cy="${sp.ground.y}" rx="${rx}" ry="${ry}" fill="url(#dp${sp.it.div})" opacity="${br}"/>`);
      }
      for (const sp of spheres) {
        if (sp.it.kind === "cat" && !sp.hov && !sp.via) continue;
        const rx = sp.R * 1.1;
        out.push(`<ellipse cx="${sp.ground.x}" cy="${sp.ground.y}" rx="${rx}" ry="${rx * Math.cos(cam.T) * 0.55}" fill="url(#dsh)"/>`);
      }
      if (ans) {
        const rx = centreSphere.R * 1.1;
        out.push(`<ellipse cx="${centre.x}" cy="${centre.y}" rx="${rx}" ry="${rx * Math.cos(cam.T) * 0.55}" fill="url(#dsh)"/>`);
      }

      // Connection Paths of the active Opportunity
      const pills: { text: string; cx: number; cy: number; along: [number, number][] }[] = [];
      if (act && pathProg > 0) {
        const at = (id: string) => spheres.find((s) => s.it.id === id) ?? (anchorTalent?.id === id ? { top: centreTop, it: { div: centreSphere.div } } : null);
        act.connectionPaths.forEach((cp, pi) => {
          const segs: [string, string, string | null][] =
            cp.distance === 2 && cp.viaTalentId
              ? [
                  [cp.fromId, cp.viaTalentId, cp.projectIds[0] ?? null],
                  [cp.viaTalentId, cp.toId, cp.projectIds[1] ?? null],
                ]
              : [[cp.fromId, cp.toId, cp.distance === 1 ? cp.projectIds[0] ?? null : null]];
          segs.forEach(([a, b, project], si) => {
            const A = at(a);
            const B = at(b);
            if (!A || !B) return;
            const dist = Math.hypot(B.top.x - A.top.x, B.top.y - A.top.y);
            const rise = Math.min(70, 0.3 * dist);
            const mx = (A.top.x + B.top.x) / 2;
            const my = (A.top.y + B.top.y) / 2 - rise;
            const d = `M${A.top.x},${A.top.y} Q${mx},${my} ${B.top.x},${B.top.y}`;
            const gid = `dl${pi}_${si}`;
            const ca = colours[A.it.div] ?? c.subtle;
            const cb = colours[B.it.div] ?? c.subtle;
            out.push(
              `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${A.top.x}" y1="${A.top.y}" x2="${B.top.x}" y2="${B.top.y}"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>`,
            );
            const len = (dist + rise * 1.2) * 1.2;
            if (cp.distance === null) {
              out.push(`<path d="${d}" fill="none" stroke="url(#${gid})" stroke-width="1.5" stroke-dasharray="4 6" opacity="${(0.8 * pathProg).toFixed(2)}"/>`);
              return;
            }
            const dash = `stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - ease(pathProg))}"`;
            out.push(`<path d="${d}" fill="none" stroke="url(#${gid})" stroke-width="7" opacity=".35" filter="url(#dglow)" ${dash}/>`);
            out.push(`<path d="${d}" fill="none" stroke="url(#${gid})" stroke-width="2.25" stroke-linecap="round" ${dash}/>`);
            if (!reduce && pathProg >= 1) {
              const u = (ts / 1.6 + si * 0.5) % 1;
              const qx = (1 - u) * (1 - u) * A.top.x + 2 * (1 - u) * u * mx + u * u * B.top.x;
              const qy = (1 - u) * (1 - u) * A.top.y + 2 * (1 - u) * u * my + u * u * B.top.y;
              out.push(`<circle cx="${qx}" cy="${qy}" r="3.2" fill="${c.text}" opacity=".9"/>`);
            }
            if (project && pathProg >= 1) {
              const title = names.project(project);
              const at = (u: number): [number, number] => [
                (1 - u) * (1 - u) * A.top.x + 2 * (1 - u) * u * mx + u * u * B.top.x,
                (1 - u) * (1 - u) * A.top.y + 2 * (1 - u) * u * my + u * u * B.top.y,
              ];
              pills.push({
                text: title.length > 34 ? `${title.slice(0, 33).trimEnd()}…` : title,
                cx: mx,
                cy: (A.top.y + 2 * my + B.top.y) / 4,
                along: [at(0.3), at(0.7)],
              });
            }
          });
        });
      }

      // spheres back to front
      const drawn = [
        ...spheres.map((s) => ({ z: s.top.z, s })),
        ...(ans ? [{ z: centreTop.z, s: null }] : []),
      ].sort((a, b) => a.z - b.z);
      hits = [];
      for (const { s } of drawn) {
        if (!s) {
          const { x, y } = centreTop;
          const r = centreSphere.R;
          const fill = centreSphere.div >= 0 ? `url(#dg${centreSphere.div})` : "url(#dgN)";
          out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c.lineStrong}"/>`);
          out.push(`<ellipse cx="${x - r * 0.3}" cy="${y - r * 0.42}" rx="${r * 0.42}" ry="${r * 0.26}" fill="url(#dhl)"/>`);
          if (centreSphere.ini)
            out.push(`<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="600" fill="${centreSphere.div >= 0 ? c.text : c.stage}">${esc(centreSphere.ini)}</text>`);
          continue;
        }
        const { x, y } = s.top;
        const r = s.R;
        const col = colours[s.it.div] ?? c.subtle;
        if (s.it.kind === "cat") {
          const big = s.hov || s.via;
          out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${big ? `url(#dg${s.it.div})` : col}" opacity="${big ? 1 : 0.5}"/>`);
          hits.push({ kind: "cat", id: s.it.id, x, y, r: Math.max(r, 8), z: s.top.z });
          continue;
        }
        const op = !act || s.isAct ? 1 : 0.55;
        out.push(`<g opacity="${op}">`);
        if (s.it.ext) out.push(`<circle cx="${x}" cy="${y}" r="${r + 4}" fill="none" stroke="${c.muted}" stroke-width="1.2" stroke-dasharray="1.5 3.5"/>`);
        out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#dg${s.it.div})" stroke="${col}" stroke-width="1"/>`);
        out.push(`<ellipse cx="${x - r * 0.3}" cy="${y - r * 0.42}" rx="${r * 0.42}" ry="${r * 0.26}" fill="url(#dhl)"/>`);
        const fs = Math.max(10, r * 0.62);
        out.push(
          `<text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${c.text}" stroke="${c.stage}" stroke-opacity=".35" stroke-width="3" paint-order="stroke">${esc(initials(s.it.name))}</text>`,
        );
        out.push(`</g>`);
        hits.push({ kind: "ans", id: s.it.id, x, y, r: r + 4, z: s.top.z });
      }

      // labels and pills: Anchor, then the active Opportunity, then the rest; nothing overlaps
      for (const s of drawn) {
        const sp = s.s;
        if (!sp) obstacles.push({ x0: centreTop.x - centreSphere.R, x1: centreTop.x + centreSphere.R, y0: centreTop.y - centreSphere.R, y1: centreTop.y + centreSphere.R });
        else if (sp.it.kind === "ans" || sp.hov || sp.via)
          obstacles.push({ x0: sp.top.x - sp.R - 2, x1: sp.top.x + sp.R + 2, y0: sp.top.y - sp.R - 2, y1: sp.top.y + sp.R + 2 });
      }
      const overlap = (b: { x0: number; x1: number; y0: number; y1: number }) =>
        obstacles.reduce(
          (a, o) => a + Math.max(0, Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * Math.max(0, Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)),
          0,
        );
      const labels: { x0: number; y0: number; text: string; strong: boolean; size: number }[] = [];
      const place = (x: number, y: number, r: number, text: string, strong: boolean, must: boolean, size = 13, cands?: [number, number][]) => {
        const w = tw(text, strong ? 600 : 500, size);
        const H = 18;
        const gap = 6;
        const C: [number, number][] = cands ?? [
          [x + r + gap, y - H / 2],
          [x - r - gap - w, y - H / 2],
          [x - w / 2, y - r - gap - H],
          [x - w / 2, y + r + gap],
          [x + r * 0.7 + gap, y - r - H],
          [x - r * 0.7 - gap - w, y - r - H],
        ];
        let best: { x0: number; x1: number; y0: number; y1: number } | null = null;
        let bo = Infinity;
        for (const [lx, ly] of C) {
          const b = { x0: lx, x1: lx + w, y0: ly, y1: ly + H };
          const o = overlap(b);
          if (o < bo) {
            bo = o;
            best = b;
          }
          if (o === 0) break;
        }
        if (!best || (bo > 0 && !must)) return;
        obstacles.push(best);
        labels.push({ x0: best.x0, y0: best.y0, text, strong, size });
      };
      if (ans && centreSphere.label) {
        const w = tw(centreSphere.label, 600, 14);
        place(centreTop.x, centreTop.y, centreSphere.R, centreSphere.label, true, true, 14, [[centreTop.x - w / 2, centreTop.y + centreSphere.R + 8]]);
      }
      spheres.filter((s) => s.it.kind === "ans" && s.isAct).forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, true, true));
      // a pill tries above the arc's top, beside it, then two other points of the arc;
      // with no free place it is left out (the route in the detail names the Project)
      const pillBoxes = pills.flatMap((pl) => {
        const w = tw(pl.text, 400, 12) + 18;
        const H = 24;
        const centres: [number, number][] = [
          [pl.cx, pl.cy - 22],
          [pl.cx, pl.cy - 46],
          [pl.cx - w / 2 - 10, pl.cy - 10],
          [pl.cx + w / 2 + 10, pl.cy - 10],
          ...pl.along.map(([x, y]): [number, number] => [x, y - 22]),
          ...pl.along.map(([x, y]): [number, number] => [x, y + 22]),
        ];
        for (const [x, y] of centres) {
          const b = { x0: x - w / 2, x1: x + w / 2, y0: y - H / 2, y1: y + H / 2 };
          if (overlap(b) === 0) {
            obstacles.push(b);
            return [{ ...b, text: pl.text }];
          }
        }
        return [];
      });
      spheres
        .filter((s) => s.it.kind === "cat" && (s.hov || s.via))
        .forEach((s) => {
          const text = `${s.it.name} · ${names.enumLabel("talentType", s.it.type)}`;
          const w = tw(text, 500, 13);
          place(s.top.x, s.top.y, s.R, text, false, true, 13, s.hov ? [[s.top.x - w / 2, s.top.y - s.R - 24]] : undefined);
        });
      spheres
        .filter((s) => s.it.kind === "ans" && !s.isAct)
        .sort((a, b) => a.it.place - b.it.place)
        .forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, false, false));

      for (const b of pillBoxes)
        out.push(
          `<rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="24" rx="6" fill="${c.panel}" stroke="${c.lineStrong}"/><text x="${(b.x0 + b.x1) / 2}" y="${b.y0 + 16}" text-anchor="middle" font-size="12" fill="${c.muted}">${esc(b.text)}</text>`,
        );
      for (const l of labels)
        out.push(
          `<text x="${l.x0}" y="${l.y0 + 13}" font-size="${l.size}" font-weight="${l.strong ? 600 : 500}" fill="${l.strong ? c.text : c.muted}" stroke="${c.stage}" stroke-opacity=".8" stroke-width="3" paint-order="stroke">${esc(l.text)}</text>`,
        );
      if (!ans) out.push(`<circle cx="${centre.x}" cy="${centre.y}" r="3" fill="${c.subtle}"/>`);

      el.innerHTML = out.join("");
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!reduce) {
        cam.targetYaw = -rad(7) * ((e.clientX - r.left) / r.width - 0.5) * 2;
        cam.targetTilt = rad(4) * ((e.clientY - r.top) / r.height - 0.5) * 2;
      }
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const h = hits.filter((hh) => Math.hypot(hh.x - x, hh.y - y) <= hh.r).sort((a, b) => b.z - a.z)[0];
      hoverCat = h?.kind === "cat" ? h.id : null;
      const p = live.current;
      const opp = h?.kind === "ans" ? p.answer?.opportunities.find((o) => o.members.some((m) => m.id === h.id)) : null;
      p.onHover(opp ? opp.id : null);
      el.style.cursor = h ? "pointer" : "default";
    };
    const onLeave = () => {
      cam.targetYaw = 0;
      cam.targetTilt = 0;
      hoverCat = null;
      live.current.onHover(null);
    };
    const onClick = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const h = hits.filter((hh) => hh.kind === "ans" && Math.hypot(hh.x - x, hh.y - y) <= hh.r).sort((a, b) => b.z - a.z)[0];
      if (!h) return;
      const p = live.current;
      const opp = p.answer?.opportunities.find((o) => o.members.some((m) => m.id === h.id));
      if (opp) p.onPin(opp.id);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("click", onClick);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("click", onClick);
    };
  }, [meta, reduce, t, names]);

  const list = answer?.opportunities ?? [];
  const active = list.find((o) => o.id === activeId) ?? null;
  const place = active ? list.indexOf(active) + 1 : 0;

  return (
    <div ref={wrap} className="absolute inset-0">
      <svg ref={svg} aria-hidden className="absolute inset-0 size-full" />
      <div className="pointer-events-none absolute top-6 left-6 flex flex-col gap-3">
        <p className="text-xs text-text-subtle">{t("disc.key")}</p>
        {active && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 text-xs text-text-muted">
            <span className="tabular">{t("card.rank", { n: place })}</span>
            <span className="text-base font-semibold text-text">{memberNames(active)}</span>
            <span className="tabular text-text">{active.score}</span>
            {pinned && !detailOpen && (
              <Button size="sm" variant="ghost" onClick={() => onPin(pinned.id)}>
                {t("card.release")}
              </Button>
            )}
            {!detailOpen && (
              <Button size="sm" variant="secondary" onClick={() => onOpen(active.id)}>
                {t("card.openDetail")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
