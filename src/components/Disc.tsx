"use client";

/*
  The Disc (docs/02-ui/disc.md): the answer placed on a tilted disc.
  Sector = Division, ring = place in the list, centre = the Anchor, rim = the
  rest of the catalogue. 2.5D: the plane is projected in code, spheres stay
  upright. Drawn into one SVG from an animation loop; all colours come from
  the theme. Everything here is also in the cards or the detail panel.
*/
import { RotateCcw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Answer, Meta } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { AnchorType } from "@/shared/query";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { Button } from "./Button";
import { divisionValue, divisionVar, themeValue } from "./division";
import { memberNames } from "./OpportunityCard";

/* Starting values (disc.md), tuned here: rings moved out so three spheres fit on the first ring. */
const P = 1200;
const RINGS = [0.42, 0.64, 0.86];
/** The background (the rest of the catalogue): size against an answer sphere, opacity, candidates per sphere. */
const CAT_SCALE = 0.55;
const CAT_OP = 0.32;
const CAT_TRIES = 24;
const OP_INACTIVE = 0.8;
const GAP_RINGS = 40;
const GAP_SECTOR = 4;
/** `top` applies before the first answer; with an answer the free area starts 16 px under the scene legend. */
const MARGIN = { top: 92, bottom: 150, side: 24 };
const SECTOR_LINE = 16;
const BASE_R = 18;
const SOCLE_H = 9;
const LIFT = 42;
const LIFT_ACTIVE = 54;
/** Below this radius (a narrow stage) spheres and their height shrink with the Disc, to at most .6. */
const SIZE_REF_R = 300;
const sizeScale = (R: number) => Math.min(1, Math.max(0.6, R / SIZE_REF_R));
/** Exploring (disc.md): zoom range, semantic zoom range, height of a catalogue sphere. */
const ZOOM_MAX = 3;
const SEM_FROM = 1.2;
const SEM_TO = 1.5;
const LIFT_CAT = 8;
const LIFT_CAT_HOV = 16;
const DRAG_MIN = 4;
/** Fastest inertia after a throw, in radians per second. */
const VEL_MAX = 3;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const rad = (d: number) => (d * Math.PI) / 180;
const pol = (r: number, deg: number): [number, number] => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
const ease = (x: number) => 1 - Math.pow(1 - x, 3);
/** A small seeded random generator (mulberry32) and a string hash, so the background is the same for the same answer. */
function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** A sector name at the back is raised above the lifted spheres in front of it. */
function backLift(midDeg: number, T: number, sc: number): number {
  return Math.max(0, Math.sin(rad(midDeg))) * (LIFT_ACTIVE + BASE_R * 1.3) * sc * Math.sin(T);
}

function sphereRadius(reach: number | null): number {
  if (!reach) return BASE_R * 0.8;
  const l = Math.min(7, Math.max(4, Math.log10(reach)));
  return BASE_R * (0.8 + ((l - 4) / 3) * 0.5);
}

/** Monochrome icon for the kind of the Anchor, engraved on the socle: lies on the plane, so it is foreshortened by `sy`. */
function anchorIcon(type: AnchorType | null, x: number, y: number, sx: number, sy: number, stroke: string, width = 1.65): string {
  const g = (inner: string) =>
    `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${sx.toFixed(3)},${sy.toFixed(3)})" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
  switch (type) {
    case "talent":
      return g(`<circle cx="0" cy="-3.2" r="3.4"/><path d="M-7,7 C-7,2.6 -3.8,0.9 0,0.9 C3.8,0.9 7,2.6 7,7"/>`);
    case "project":
      return g(
        `<rect x="-8" y="-6" width="16" height="12" rx="2"/><line x1="-8" y1="-2" x2="8" y2="-2"/><line x1="-3" y1="-6" x2="-5" y2="-2"/><line x1="3" y1="-6" x2="1" y2="-2"/>`,
      );
    case "brand":
      return g(`<path d="M-7,-7 L0,-7 L7,0 L0,7 L-7,0 Z"/><circle cx="-3" cy="-3" r="1.2" fill="${stroke}" stroke="none"/>`);
    case "genre":
      return g(
        `<line x1="-6" y1="3" x2="-6" y2="-2"/><line x1="-2" y1="6" x2="-2" y2="-6"/><line x1="2" y1="4" x2="2" y2="-4"/><line x1="6" y1="2" x2="6" y2="-1"/>`,
      );
    case "segment":
      return g(
        `<circle cx="-2.5" cy="-3" r="2.6"/><path d="M-7.5,6 C-7.5,2.6 -5.3,1.2 -2.5,1.2 C0.3,1.2 2.5,2.6 2.5,6"/><circle cx="4.5" cy="-2.4" r="1.9"/><path d="M4.5,1.4 C6.6,1.4 8.2,2.7 8.2,5.4"/>`,
      );
    default:
      return g(
        `<circle cx="0" cy="0" r="5.5"/><line x1="0" y1="-8.5" x2="0" y2="-4.5"/><line x1="0" y1="4.5" x2="0" y2="8.5"/><line x1="-8.5" y1="0" x2="-4.5" y2="0"/><line x1="4.5" y1="0" x2="8.5" y2="0"/>`,
      );
  }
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

/** Convex hull (monotone chain) of screen points: the outline of the socle's side. */
function convexHull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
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
  /** Catalogue tick: plane angle and length. */
  ang: number;
  len: number;
}

interface Layout {
  secs: Sector[];
  items: Item[];
  best: Map<string, number>;
}

function layoutDisc(meta: Meta, answer: Answer | null, geo: Geo, baseT: number): Layout {
  const secs = sectors(meta.divisions.length);
  const R = geo.R;
  const sc = sizeScale(R);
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
          const p = project(px, py, LIFT * sc, baseT, yaw, 0, 0);
          return { a: offset(k), x: p.x, y: p.y, r: sphereRadius(reach.get(e.id) ?? null) * sc * p.s };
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
      items.push({ kind: "ans", id: e.id, name: t.name, type: t.type, div, ext: t.isExternal, px, py, r: sphereRadius(reach.get(e.id) ?? null) * sc, place: e.place, ang: 0, len: 0 });
    });
  }

  // the background: everyone else, spread evenly but at random over its Division's sector (best of a few random candidates)
  const taken: { x: number; y: number; r: number }[] = [
    { x: 0, y: 0, r: 0.2 * R },
    ...items.map((it) => ({ x: it.px, y: it.py, r: it.r * 1.6 + 8 })),
  ];
  const rMin = 0.24 * R;
  const rMax = 0.95 * R;
  for (const sec of secs) {
    const rest = meta.talents
      .filter((t) => divOf.get(t.divisionId) === sec.div && !best.has(t.id) && t.id !== anchorTalent)
      .sort((a, b) => a.name.localeCompare(b.name));
    const rand = seeded(hash(meta.divisions[sec.div]?.id ?? String(sec.div)));
    for (const t of rest) {
      const r = sphereRadius(t.reach) * CAT_SCALE * sc;
      let pick: [number, number] = [0, 0];
      let pickAng = sec.mid;
      let bestGap = -Infinity;
      for (let k = 0; k < CAT_TRIES; k++) {
        const ang = sec.start + 3 + rand() * (sec.width - 6);
        // uniform over the area of the sector, not over the radius
        const rr = Math.sqrt(rMin * rMin + rand() * (rMax * rMax - rMin * rMin));
        const [x, y] = pol(rr, ang);
        const gap = Math.min(...taken.map((o) => Math.hypot(o.x - x, o.y - y) - o.r - r));
        if (gap > bestGap) {
          bestGap = gap;
          pick = [x, y];
          pickAng = ang;
        }
      }
      taken.push({ x: pick[0], y: pick[1], r: r + 4 });
      items.push({ kind: "cat", id: t.id, name: t.name, type: t.type, div: sec.div, ext: t.isExternal, px: pick[0], py: pick[1], r, place: 99, ang: pickAng, len: 0 });
    }
  }
  return { secs, items, best };
}

/** Sector names: the room each needs, measured, on one line or broken over two. */
interface NameRoom {
  w: number;
  lines: 1 | 2;
}

function fit(w: number, h: number, top: number, names: NameRoom): { geo: Geo; baseT: number } {
  const uw = w - 2 * MARGIN.side;
  const uh = h - top - MARGIN.bottom;
  // the width left for the Disc itself, once the sector names at both sides have their room
  const ratio = uh / Math.max(1, uw - 2 * names.w);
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
    // the camera turns, so a sector name may stand at any angle; at the sides it runs outwards
    const ey = 12 + (names.lines - 1) * (SECTOR_LINE / 2);
    for (let d = 0; d < 360; d += 15) {
      const [px, py] = pol(R + 30, d);
      const p = project(px, py, 0, baseT, 0, 0, 0);
      const y = p.y - backLift(d, baseT, sizeScale(R));
      const cs = Math.cos(rad(d));
      if (cs > 0.25) add(p.x + names.w, y, 0, ey);
      else if (cs < -0.25) add(p.x - names.w, y, 0, ey);
      add(p.x, y, Math.abs(cs) > 0.25 ? 0 : names.w / 2, ey);
    }
    const sc = sizeScale(R);
    const b = project(0, RINGS[2] * R, LIFT_ACTIVE * sc, baseT, 0, 0, 0);
    add(b.x, b.y, 30 * sc * b.s, 30 * sc * b.s + 24);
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
    geo: { R: lo, w, h, cx: MARGIN.side + (uw - (b.x1 - b.x0)) / 2 - b.x0, cy: top + (uh - (b.y1 - b.y0)) / 2 - b.y0 },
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
  /** True on T0 before the first answer: hides key and disables rim hover behind the centered Composer. */
  hero?: boolean;
  pinned: Opportunity | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
  onOpen: (id: string) => void;
  onSelectAnchor: (talentId: string) => void;
  t: Translate;
  names: Names;
}

export function Disc(props: Props) {
  const { meta, answer, activeId, turnToId, pinned, detailOpen, hero = false, t, names, onPin, onOpen } = props;
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef(props);
  const size = useRef<{ w: number; h: number } | null>(null);
  const legend = useRef<HTMLDivElement>(null);
  /** Where the free area of the stage starts: under the scene legend once it is shown. */
  const freeTop = useRef(MARGIN.top);
  const wake = useRef<(() => void) | null>(null);
  const resetView = useRef<(() => void) | null>(null);
  /** The view differs from the default (zoomed, panned or turned by hand): shows "Reset view". */
  const [viewChanged, setViewChanged] = useState(false);

  useEffect(() => {
    live.current = props;
    wake.current?.();
  }, [props, answer, activeId, turnToId, detailOpen, hero, pinned]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      size.current = { w: e.contentRect.width, h: e.contentRect.height };
      wake.current?.();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the scene legend's height depends only on the stage width; the Disc fits under it
  const legendShown = !!answer && !hero;
  useEffect(() => {
    const el = legend.current;
    if (!el) {
      freeTop.current = MARGIN.top;
      wake.current?.();
      return;
    }
    const ro = new ResizeObserver(() => {
      freeTop.current = Math.round(el.offsetTop + el.offsetHeight + 16);
      wake.current?.();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [legendShown]);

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
    // a sector name on one line, or broken at the space that makes the longer line shortest
    const splitName = (name: string): string[] => {
      const words = name.split(" ");
      let bestLines = [name];
      let bestW = Infinity;
      for (let i = 1; i < words.length; i++) {
        const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
        const w = Math.max(...lines.map((l) => tw(l, 500, 13)));
        if (w < bestW) {
          bestW = w;
          bestLines = lines;
        }
      }
      return bestLines;
    };
    const divNames = meta.divisions.map((d) => d.name);
    const roomFor = (lines: 1 | 2): NameRoom => ({
      lines,
      w: Math.max(0, ...divNames.map((n) => Math.max(...(lines === 1 ? [n] : splitName(n)).map((l) => tw(l, 500, 13))))),
    });
    let twoLineNames = false;

    let layout: Layout = { secs: [], items: [], best: new Map() };
    let lastAnswer: Answer | null | undefined = undefined;
    let lastTurnId: string | null | undefined = undefined;
    let answerT = performance.now();
    // a change of the active Opportunity eases in: per-sphere lift, opacity and light; per-sector light; the path draws again
    let lastActId: string | null | undefined = undefined;
    let actT = 0;
    const anim = new Map<string, { lift: number; op: number; pool: number; grow: number; x: number; y: number }>();
    const secGlow = new Map<number, number>();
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
<linearGradient id="dTile" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c.raised}"/><stop offset="100%" stop-color="${c.panel}"/></linearGradient>
<radialGradient id="dhl"><stop offset="0%" stop-color="${c.text}" stop-opacity=".7"/><stop offset="100%" stop-color="${c.text}" stop-opacity="0"/></radialGradient>
<radialGradient id="dfill"><stop offset="0%" stop-color="${c.text}" stop-opacity=".05"/><stop offset="100%" stop-color="${c.text}" stop-opacity=".012"/></radialGradient>
<filter id="dglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>
</defs>`;

    // exploring: zoom and pan act on projected positions, so text keeps its size; drag turns the camera
    const view = { z: 1, zTo: 1, x: 0, y: 0, xTo: 0, yTo: 0, vel: 0, userTurned: false, changed: false };
    let turnMid: number | null = null;
    const proj = (px: number, py: number, h: number) => {
      const q = project(px, py, h, cam.T, cam.yaw, geo.cx, geo.cy);
      return { x: geo.cx + (q.x - geo.cx) * view.z + view.x, y: geo.cy + (q.y - geo.cy) * view.z + view.y, s: q.s * view.z, z: q.z };
    };
    /** Keeps the centre of the Disc on the stage; at zoom 1 there is no pan. */
    const clampPan = (z: number, x: number, y: number): [number, number] => {
      const m = (z - 1) * geo.R * 1.2;
      return [clamp(x, -m, m), clamp(y, -m, m)];
    };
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

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    wake.current = schedule;

    const frame = (now: number) => {
      raf = 0;
      const p = live.current;
      const sz = size.current;
      if (!sz || sz.w < 200) {
        if (!reduce) schedule();
        return;
      }
      // the stage changes size (first answer, window): fit again, keep everything else
      const sizeKey = `${Math.round(sz.w)}x${Math.round(sz.h)}x${freeTop.current}`;
      if (sizeKey !== fittedFor) {
        fittedFor = sizeKey;
        // names on two lines only when that makes the Disc clearly larger (a narrow stage)
        const one = fit(sz.w, sz.h, freeTop.current, roomFor(1));
        const two = fit(sz.w, sz.h, freeTop.current, roomFor(2));
        twoLineNames = two.geo.R >= 1.1 * one.geo.R;
        const f = twoLineNames ? two : one;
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
        // drop items that left the Disc (such as the new Anchor) so they fly out from the centre if they return later
        const present = new Set(layout.items.map((it) => it.id));
        for (const id of anim.keys()) if (!present.has(id)) anim.delete(id);
        answerT = now;
      }
      // camera turn: the sector of the opened, pinned or first Opportunity comes to the front
      if (p.turnToId !== lastTurnId) {
        lastTurnId = p.turnToId;
        const o = p.answer?.opportunities.find((x) => x.id === p.turnToId);
        const div = o ? meta.divisions.findIndex((d) => d.id === o.members[0].divisionId) : -1;
        const sec = layout.secs[div];
        if (sec) {
          turnMid = sec.mid;
          cam.turnTarget = yawToFront(sec.mid, cam.turn);
          view.vel = 0;
          view.userTurned = false;
          if (reduce) cam.turn = cam.turnTarget;
        }
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const kv = reduce ? 1 : 1 - Math.exp(-14 * dt);
      view.z += (view.zTo - view.z) * kv;
      view.x += (view.xTo - view.x) * kv;
      view.y += (view.yTo - view.y) * kv;
      if (Math.abs(view.zTo - view.z) < 1e-3) view.z = view.zTo;
      if (view.vel !== 0) {
        // inertia after a drag: about .6 s to stop
        cam.turn += view.vel * dt;
        cam.turnTarget = cam.turn;
        view.vel *= Math.exp(-5 * dt);
        if (Math.abs(view.vel) < 0.02) view.vel = 0;
      }
      // zoomed in, the drawing fades out under the scene legend instead of running beneath its text
      const fade = view.z > 1.01 ? `linear-gradient(180deg, transparent ${freeTop.current - 6}px, #000 ${freeTop.current + 26}px)` : "";
      if (el.style.maskImage !== fade) el.style.maskImage = fade;
      const changed = view.zTo > 1.001 || view.userTurned;
      if (changed !== view.changed) {
        view.changed = changed;
        setViewChanged(changed);
      }
      /** 0 → 1 as the zoom goes from SEM_FROM to SEM_TO: the names of the catalogue appear. */
      const sem = clamp((view.z - SEM_FROM) / (SEM_TO - SEM_FROM), 0, 1);
      if (!reduce) {
        cam.turn += (cam.turnTarget - cam.turn) * (1 - Math.exp(-3.2 * dt));
        const k = 1 - Math.exp(-7 * dt);
        cam.yaw += (cam.turn + cam.targetYaw - cam.yaw) * k;
        cam.T += (cam.baseT + cam.targetTilt - cam.T) * k;
      } else {
        cam.yaw = cam.turn;
        cam.T = cam.baseT;
      }
      const ts = now / 1000;
      const R = geo.R;
      const sc = sizeScale(R);
      const ans = p.answer;
      const act = ans?.opportunities.find((o) => o.id === p.activeId) ?? null;
      const actIds = new Set(act?.members.map((m) => m.id) ?? []);
      const actDiv = act ? meta.divisions.findIndex((d) => d.id === act.members[0].divisionId) : -1;
      if (p.activeId !== lastActId) {
        lastActId = p.activeId;
        actT = now;
      }
      // about .24 s to settle (design-system.md, motion "base")
      const ks = reduce ? 1 : 1 - Math.exp(-dt / 0.07);
      const smooth = (from: number, to: number) => from + (to - from) * ks;
      // positions settle in about .6 s
      const kp = reduce ? 1 : 1 - Math.exp(-dt / 0.16);
      // a new answer: the path draws after the spheres arrive; a new active Opportunity: it draws at once, faster
      const pathRaw = actT - answerT > 300 ? (now - actT) / 350 : (now - answerT - 780) / 600;
      const pathProg = reduce ? 1 : Math.min(1, Math.max(0, pathRaw));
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
      const obstacles: { x0: number; x1: number; y0: number; y1: number }[] = [];
      [t("disc.ring1"), t("disc.ring2"), t("disc.ring3")].forEach((s, i) => {
        const [px, py] = pol(R * RINGS[i], 90);
        const q = proj(px, py, 0);
        const rw = tw(s, 400, 12);
        obstacles.push({ x0: q.x - rw / 2 - 2, x1: q.x + rw / 2 + 2, y0: q.y - 8, y1: q.y + 6 });
        out.push(`<text x="${q.x}" y="${q.y + 4}" text-anchor="middle" font-size="12" fill="${c.subtle}" style="font-variant-numeric:tabular-nums">${esc(s)}</text>`);
      });

      // sectors: edges, rim arc in the Division colour, name outside the rim
      for (const s of layout.secs) {
        const g = smooth(secGlow.get(s.div) ?? 0, s.div === actDiv ? 1 : 0);
        secGlow.set(s.div, g);
        const lit = g > 0.5;
        const col = colours[s.div];
        if (g > 0.01) out.push(`<polygon points="${centre.x},${centre.y} ${poly(R, s.start, s.end)}" fill="${col}" opacity="${(0.05 * g).toFixed(3)}"/>`);
        for (const a of [s.start, s.end]) {
          const [x1, y1] = pol(R * 0.22, a);
          const [x2, y2] = pol(R, a);
          const p1 = proj(x1, y1, 0);
          const p2 = proj(x2, y2, 0);
          out.push(`<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${c.line}"/>`);
        }
        const arc = poly(R + 6, s.start + 1, s.end - 1);
        if (g > 0.01) out.push(`<polyline points="${arc}" fill="none" stroke="${col}" stroke-width="5" opacity="${(0.55 * g).toFixed(3)}" filter="url(#dglow)"/>`);
        out.push(`<polyline points="${arc}" fill="none" stroke="${col}" stroke-width="${(1.5 + g).toFixed(2)}" opacity="${(0.45 + 0.55 * g).toFixed(3)}" stroke-linecap="round"/>`);
        const [px, py] = pol(R + 30, s.mid);
        const q0 = proj(px, py, 0);
        const seen = s.mid + (cam.yaw * 180) / Math.PI;
        const q = { x: q0.x, y: q0.y - backLift(seen, cam.T, sc) * view.z };
        const cs = Math.cos(rad(seen));
        const anchor = cs > 0.25 ? "start" : cs < -0.25 ? "end" : "middle";
        const label = meta.divisions[s.div].name;
        const lines = twoLineNames ? splitName(label) : [label];
        const w = Math.max(...lines.map((l) => tw(l, 500, 13)));
        const x0 = anchor === "start" ? q.x : anchor === "end" ? q.x - w : q.x - w / 2;
        const half = ((lines.length - 1) * SECTOR_LINE) / 2;
        obstacles.push({ x0, x1: x0 + w, y0: q.y - 10 - half, y1: q.y + 8 + half });
        const spans = lines.map((l, i) => `<tspan x="${q.x}" y="${q.y + 4 - half + i * SECTOR_LINE}">${esc(l)}</tspan>`).join("");
        out.push(`<text text-anchor="${anchor}" font-size="13" font-weight="500" fill="${lit ? c.text : c.muted}">${spans}</text>`);
      }

      // spheres
      const bridgeIds = new Set<string>();
      const hostIds = new Set<string>();
      act?.connectionPaths.forEach((cp) => {
        if (cp.viaTalentId) bridgeIds.add(cp.viaTalentId);
        if (!layout.best.has(cp.toId)) hostIds.add(cp.toId);
      });
      const focus = p.detailOpen && !!act;
      const spheres = layout.items.map((it, idx) => {
        let { px, py } = it;
        let h = it.kind === "cat" ? 0 : LIFT * sc;
        const isAct = actIds.has(it.id);
        const bridge = bridgeIds.has(it.id);
        const host = hostIds.has(it.id);
        const onPath = bridge || host;
        const hov = hoverCat === it.id;
        // the background stands low, small and dim; hovering lifts it slightly to show it is clickable; on an active path it rises to answer height
        const liftTo = it.kind === "ans" ? (isAct ? LIFT_ACTIVE : LIFT) * sc : onPath ? LIFT * sc : (hov ? LIFT_CAT_HOV : LIFT_CAT) * sc;
        const opTo = it.kind === "ans" ? (!act || isAct || onPath ? 1 : focus ? 0.24 : OP_INACTIVE) : onPath || hov ? 1 : focus ? 0.15 : CAT_OP;
        const growTo = it.kind === "cat" && onPath ? 1 / CAT_SCALE : 1;
        const prev = anim.get(it.id);
        // a new answer: every sphere glides from where it was (a chosen Talent leaves the background for its ring); a new one flies in from the centre
        const a = prev
          ? {
              lift: smooth(prev.lift, liftTo),
              op: smooth(prev.op, opTo),
              pool: smooth(prev.pool, isAct ? 1 : 0),
              grow: smooth(prev.grow, growTo),
              x: prev.x + (px - prev.x) * kp,
              y: prev.y + (py - prev.y) * kp,
            }
          : { lift: liftTo, op: opTo, pool: isAct ? 1 : 0, grow: growTo, x: it.kind === "ans" && !reduce ? 0 : px, y: it.kind === "ans" && !reduce ? 0 : py };
        anim.set(it.id, a);
        h = a.lift;
        px = a.x;
        py = a.y;
        if (it.kind === "ans" && !reduce) h += 2 * Math.sin((ts * 2 * Math.PI) / 3.2 + idx);
        const r = it.kind === "cat" ? it.r * a.grow : it.r;
        const ground = proj(px, py, 0);
        const top = proj(px, py, h);
        return { it, ground, top, R: r * top.s, isAct, bridge, host, onPath, hov, op: a.op, pool: a.pool, grow: a.grow };
      });
      const anchorType = ans?.anchor?.type ?? null;
      const anchorTalent = anchorType === "talent" ? meta.talents.find((x) => x.id === ans!.anchor!.id) : null;
      const anchorDiv = anchorTalent ? meta.divisions.findIndex((d) => d.id === anchorTalent.divisionId) : -1;
      // the socle: a low round pedestal exactly on the centre, the same for every kind of Anchor
      const socleR = Math.min(34, Math.max(22, 0.13 * R));
      const socleTop = proj(0, 0, SOCLE_H);
      const socleRing = (h: number) => {
        const pts: [number, number][] = [];
        for (let d = 0; d < 360; d += 6) {
          const [px, py] = pol(socleR, d);
          const q = proj(px, py, h);
          pts.push([q.x, q.y]);
        }
        return pts;
      };
      const socleTopPts = socleRing(SOCLE_H);
      const socleAll = [...socleRing(0), ...socleTopPts];
      const socleBox = {
        x0: Math.min(...socleAll.map((q) => q[0])) - 2,
        x1: Math.max(...socleAll.map((q) => q[0])) + 2,
        y0: Math.min(...socleAll.map((q) => q[1])) - 2,
        y1: Math.max(...socleAll.map((q) => q[1])) + 2,
      };

      hits = [];
      // light pools under the active spheres
      for (const sp of spheres) {
        if (sp.it.kind !== "ans" || sp.pool < 0.01) continue;
        const rx = sp.R * 3.2;
        const ry = rx * Math.cos(cam.T) * 0.9;
        const br = reduce ? 1 : 0.85 + 0.15 * Math.sin((ts * 2 * Math.PI) / 2.4);
        out.push(`<ellipse cx="${sp.ground.x}" cy="${sp.ground.y}" rx="${rx}" ry="${ry}" fill="url(#dp${sp.it.div})" opacity="${(br * sp.pool).toFixed(3)}"/>`);
      }

      // Connection Paths of the active Opportunity
      const pills: { text: string; cx: number; cy: number; along: [number, number][] }[] = [];
      // two paths of a group may share a segment: its arc and pill are drawn once
      const segDone = new Set<string>();
      if (act && pathProg > 0) {
        const at = (id: string) => spheres.find((s) => s.it.id === id) ?? (anchorTalent?.id === id ? { top: socleTop, it: { div: anchorDiv } } : null);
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
            const segKey = [a, b].sort().join("|") + `|${project ?? ""}|${cp.distance}`;
            if (segDone.has(segKey)) return;
            segDone.add(segKey);
            const dist = Math.hypot(B.top.x - A.top.x, B.top.y - A.top.y);
            const rise = Math.min(110, 0.45 * dist);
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
              const atU = (u: number): [number, number] => [
                (1 - u) * (1 - u) * A.top.x + 2 * (1 - u) * u * mx + u * u * B.top.x,
                (1 - u) * (1 - u) * A.top.y + 2 * (1 - u) * u * my + u * u * B.top.y,
              ];
              pills.push({
                text: title.length > 28 ? `${title.slice(0, 27).trimEnd()}…` : title,
                cx: mx,
                cy: (A.top.y + 2 * my + B.top.y) / 4,
                along: [atU(0.32), atU(0.68)],
              });
            }
          });
        });
      }

      // spheres and center anchor, back to front
      const drawn = [
        ...spheres.filter((s) => s.it.kind === "ans" || s.grow > 0.02).map((s) => ({ z: s.top.z, s })),
        { z: socleTop.z, s: null },
      ].sort((a, b) => a.z - b.z);
      for (const { s } of drawn) {
        if (!s) {
          // side of the cylinder = hull of both rims; then the top face with the engraved icon
          const hull = convexHull(socleAll);
          out.push(`<polygon points="${hull.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${c.panel}" stroke="${c.line}" stroke-width="1"/>`);
          const topPts = socleTopPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
          out.push(`<polygon points="${topPts}" fill="url(#dTile)" stroke="${c.lineStrong}" stroke-width="1"/>`);
          const inner = socleTopPts.map(([x, y]) => `${(socleTop.x + (x - socleTop.x) * 0.78).toFixed(1)},${(socleTop.y + (y - socleTop.y) * 0.78).toFixed(1)}`).join(" ");
          out.push(`<polygon points="${inner}" fill="none" stroke="${c.line}" stroke-width="1"/>`);
          if (ans) {
            const sx = socleTop.s * (socleR / 26);
            const sy = sx * Math.cos(cam.T);
            out.push(anchorIcon(anchorType, socleTop.x, socleTop.y + 0.8, sx, sy, c.stage, 2.2));
            out.push(anchorIcon(anchorType, socleTop.x, socleTop.y, sx, sy, c.muted, 1.5));
          }
          continue;
        }
        const { x, y } = s.top;
        const r = s.R;
        const col = colours[s.it.div] ?? c.subtle;
        // the stem: from the bottom of the sphere to where it stands on the plane
        const stem = (op: number) => {
          if (s.ground.y > y + r + 1)
            out.push(
              `<line x1="${x.toFixed(1)}" y1="${(y + r).toFixed(1)}" x2="${s.ground.x.toFixed(1)}" y2="${s.ground.y.toFixed(1)}" stroke="${col}" stroke-width="1" opacity="${op}"/><ellipse cx="${s.ground.x.toFixed(1)}" cy="${s.ground.y.toFixed(1)}" rx="2" ry="${(2 * Math.cos(cam.T)).toFixed(2)}" fill="${col}" opacity="${op}"/>`,
            );
        };
        const isCat = s.it.kind === "cat";
        out.push(`<g opacity="${(isCat ? Math.min(s.op, s.grow * 1.6) : s.op).toFixed(3)}">`);
        stem(isCat ? 0.9 : 0.45 + 0.45 * s.pool);
        if (s.it.ext) out.push(`<circle cx="${x}" cy="${y}" r="${r + 4}" fill="none" stroke="${c.muted}" stroke-width="1.2" stroke-dasharray="1.5 3.5"/>`);
        if (isCat && s.hov) out.push(`<circle cx="${x}" cy="${y}" r="${r + (s.it.ext ? 7 : 3.5)}" fill="none" stroke="${col}" stroke-opacity=".7" stroke-width="1.2"/>`);
        if (s.bridge) {
          const d = r + 5;
          out.push(`<polygon points="${x},${y - d} ${x + d},${y} ${x},${y + d} ${x - d},${y}" fill="none" stroke="${c.text}" stroke-opacity=".45" stroke-width="1.1"/>`);
        }
        out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#dg${s.it.div})" stroke="${col}" stroke-width="1"/>`);
        out.push(`<ellipse cx="${x - r * 0.3}" cy="${y - r * 0.42}" rx="${r * 0.42}" ry="${r * 0.26}" fill="url(#dhl)"/>`);
        out.push(`</g>`);
        hits.push(isCat ? { kind: "cat", id: s.it.id, x, y, r: Math.max(r + 4, 12), z: s.top.z } : { kind: "ans", id: s.it.id, x, y, r: r + 4, z: s.top.z });
      }

      // labels and pills: Anchor, then the active Opportunity and path nodes, then pills, then the rest; nothing overlaps
      const softObstacles: { x0: number; x1: number; y0: number; y1: number }[] = [];
      for (const s of drawn) {
        const sp = s.s;
        if (!sp) obstacles.push(socleBox);
        else if (sp.isAct || sp.hov || sp.onPath || (!focus && sp.it.kind === "ans") || (sp.it.kind === "cat" && sem > 0.4))
          obstacles.push({ x0: sp.top.x - sp.R - 3, x1: sp.top.x + sp.R + 3, y0: sp.top.y - sp.R - 3, y1: sp.top.y + sp.R + 3 });
        else if (focus && sp.it.kind === "ans")
          softObstacles.push({ x0: sp.top.x - sp.R - 2, x1: sp.top.x + sp.R + 2, y0: sp.top.y - sp.R - 2, y1: sp.top.y + sp.R + 2 });
      }
      const boxOverlap = (list: { x0: number; x1: number; y0: number; y1: number }[], b: { x0: number; x1: number; y0: number; y1: number }) =>
        list.reduce(
          (a, o) => a + Math.max(0, Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * Math.max(0, Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)),
          0,
        );
      const overlap = (b: { x0: number; x1: number; y0: number; y1: number }) => boxOverlap(obstacles, b);
      const labels: { x0: number; y0: number; text: string; strong: boolean; subtle?: boolean; size: number }[] = [];
      const place = (
        x: number,
        y: number,
        r: number,
        text: string,
        strong: boolean,
        must: boolean,
        size = 13,
        cands?: [number, number][],
        subtle = false,
      ) => {
        const w = tw(text, strong ? 600 : 500, size);
        const H = size + 6;
        const gap = 7;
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
          const b = { x0: lx - 2, x1: lx + w + 2, y0: ly - 1, y1: ly + H + 1 };
          const o = overlap(b);
          if (o < bo) {
            bo = o;
            best = b;
          }
          if (o === 0) break;
        }
        if (!best || (bo > 0 && !must)) return;
        obstacles.push(best);
        labels.push({ x0: best.x0 + 2, y0: best.y0 + 1, text, strong, subtle, size });
      };
      spheres.filter((s) => s.it.kind === "ans" && s.isAct).forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, true, true));
      // a via Talent that is itself in the answer keeps its name, also while the card detail is open
      spheres.filter((s) => s.it.kind === "ans" && !s.isAct && s.bridge).forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, false, true));
      // Path endpoints (via / host) use just their name so Project pills have room; hover still shows "{name} · {type}".
      spheres
        .filter((s) => s.it.kind === "cat" && (s.hov || s.onPath))
        .forEach((s) => {
          const text = s.hov ? `${s.it.name} · ${names.enumLabel("talentType", s.it.type)}` : s.it.name;
          const w = tw(text, 500, 13);
          const r = s.onPath ? s.R : 6;
          place(s.top.x, s.top.y, r, text, false, true, 13, s.hov ? [[s.top.x - w / 2, s.top.y - r - 24], [s.top.x - w / 2, s.top.y + r + 6]] : undefined);
        });
      // A pill tries above/below the arc apex, beside it, then two points along the arc; prefers spots clear of dimmed spheres too.
      const pillBoxes = pills.flatMap((pl) => {
        const w = tw(pl.text, 400, 12) + 18;
        const H = 24;
        const centres: [number, number][] = [
          [pl.cx, pl.cy - 20],
          [pl.cx, pl.cy - 44],
          [pl.cx, pl.cy + 20],
          [pl.cx - w / 2 - 10, pl.cy - 8],
          [pl.cx + w / 2 + 10, pl.cy - 8],
          ...pl.along.map(([x, y]): [number, number] => [x, y - 20]),
          ...pl.along.map(([x, y]): [number, number] => [x, y + 20]),
        ];
        let best: { x0: number; x1: number; y0: number; y1: number; soft: number } | null = null;
        for (const [x, y] of centres) {
          const b = { x0: x - w / 2, x1: x + w / 2, y0: y - H / 2, y1: y + H / 2 };
          if (overlap(b) === 0) {
            const soft = boxOverlap(softObstacles, b);
            if (!best || soft < best.soft) best = { ...b, soft };
            if (soft === 0) break;
          }
        }
        if (!best) return [];
        obstacles.push(best);
        return [{ x0: best.x0, x1: best.x1, y0: best.y0, y1: best.y1, text: pl.text }];
      });
      if (!focus) {
        spheres
          .filter((s) => s.it.kind === "ans" && !s.isAct && !s.bridge)
          .sort((a, b) => a.it.place - b.it.place)
          .forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, false, false));
      }
      if (sem > 0.4 && !focus) {
        spheres
          .filter((s) => s.it.kind === "cat" && !s.onPath && !s.hov && s.grow > 0.5)
          .forEach((s) => place(s.top.x, s.top.y, s.R, s.it.name, false, false, 12, undefined, true));
      }

      for (const b of pillBoxes)
        out.push(
          `<rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="24" rx="6" fill="${c.panel}" stroke="${c.lineStrong}"/><text x="${(b.x0 + b.x1) / 2}" y="${b.y0 + 16}" text-anchor="middle" font-size="12" fill="${c.muted}">${esc(b.text)}</text>`,
        );
      for (const l of labels)
        out.push(
          `<text x="${l.x0}" y="${l.y0 + l.size}" font-size="${l.size}" font-weight="${l.strong ? 600 : 500}" fill="${l.subtle ? c.subtle : l.strong ? c.text : c.muted}" stroke="${c.stage}" stroke-opacity=".8" stroke-width="3" paint-order="stroke">${esc(l.text)}</text>`,
        );

      el.innerHTML = out.join("");
      if (!reduce) schedule();
    };
    schedule();

    const hitAt = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const under = hits.filter((hh) => Math.hypot(hh.x - x, hh.y - y) <= hh.r);
      const sphere = under.filter((hh) => hh.kind === "ans").sort((a, b) => b.z - a.z)[0];
      return sphere ?? under.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    };
    // drag turns the camera; a press that moves less than DRAG_MIN stays a click
    let press: { id: number; x: number; lastX: number; lastT: number; dragging: boolean } | null = null;
    let swallowClick = false;
    const onDown = (e: PointerEvent) => {
      if (live.current.hero || e.button !== 0) return;
      press = { id: e.pointerId, x: e.clientX, lastX: e.clientX, lastT: performance.now(), dragging: false };
      view.vel = 0;
    };
    const onDrag = (e: PointerEvent): boolean => {
      if (!press || e.pointerId !== press.id) return false;
      if (!press.dragging) {
        if (Math.abs(e.clientX - press.x) < DRAG_MIN) return false;
        press.dragging = true;
        el.setPointerCapture(e.pointerId);
        el.style.cursor = "grabbing";
        live.current.onHover(null);
      }
      const now = performance.now();
      // one pixel at the front of the Disc moves the rim by about one pixel
      const d = (e.clientX - press.lastX) / Math.max(60, geo.R * view.z);
      // the front of the Disc follows the pointer
      cam.turn += d;
      cam.turnTarget = cam.turn;
      const dtm = Math.max(8, now - press.lastT) / 1000;
      view.vel = reduce ? 0 : clamp(0.6 * view.vel + 0.4 * (d / dtm), -VEL_MAX, VEL_MAX);
      press.lastX = e.clientX;
      press.lastT = now;
      view.userTurned = true;
      schedule();
      return true;
    };
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (press.dragging) {
        swallowClick = true;
        el.releasePointerCapture(e.pointerId);
        el.style.cursor = "default";
        // a pause before letting go means no throw
        if (performance.now() - press.lastT > 80) view.vel = 0;
      }
      press = null;
      schedule();
    };
    const onWheel = (e: WheelEvent) => {
      if (live.current.hero) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const z0 = view.zTo;
      const z1 = clamp(z0 * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.075 : 0.0025)), 1, ZOOM_MAX);
      // the point under the pointer stays under it
      const ux = (mx - geo.cx - view.xTo) / z0;
      const uy = (my - geo.cy - view.yTo) / z0;
      [view.xTo, view.yTo] = clampPan(z1, mx - geo.cx - ux * z1, my - geo.cy - uy * z1);
      view.zTo = z1;
      schedule();
    };
    const reset = () => {
      view.zTo = 1;
      view.xTo = 0;
      view.yTo = 0;
      view.vel = 0;
      view.userTurned = false;
      if (turnMid !== null) cam.turnTarget = yawToFront(turnMid, cam.turn);
      if (reduce) cam.turn = cam.turnTarget;
      schedule();
    };
    resetView.current = reset;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "0" || e.ctrlKey || e.metaKey || e.altKey || live.current.hero) return;
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(tg.tagName))) return;
      reset();
    };
    const onMove = (e: PointerEvent) => {
      if (onDrag(e) || press?.dragging) return;
      const r = el.getBoundingClientRect();
      if (!reduce) {
        cam.targetYaw = -rad(7) * ((e.clientX - r.left) / r.width - 0.5) * 2;
        cam.targetTilt = rad(4) * ((e.clientY - r.top) / r.height - 0.5) * 2;
      }
      const p = live.current;
      if (p.hero) {
        if (hoverCat !== null) {
          hoverCat = null;
          schedule();
        }
        el.style.cursor = "default";
        return;
      }
      const h = hitAt(e);
      const nextCat = h?.kind === "cat" ? h.id : null;
      if (nextCat !== hoverCat) {
        hoverCat = nextCat;
        schedule();
      }
      const opp = h?.kind === "ans" ? p.answer?.opportunities.find((o) => o.members.some((m) => m.id === h.id)) : null;
      p.onHover(opp ? opp.id : null);
      el.style.cursor = h ? "pointer" : "default";
    };
    const onLeave = () => {
      cam.targetYaw = 0;
      cam.targetTilt = 0;
      if (hoverCat !== null) {
        hoverCat = null;
        schedule();
      }
      live.current.onHover(null);
    };
    const onClick = (e: MouseEvent) => {
      const p = live.current;
      if (swallowClick) {
        swallowClick = false;
        return;
      }
      if (p.hero) return;
      const h = hitAt(e);
      if (!h) return;
      if (h.kind === "cat") {
        hoverCat = null;
        p.onSelectAnchor(h.id);
        schedule();
        return;
      }
      const opp = p.answer?.opportunities.find((o) => o.members.some((m) => m.id === h.id));
      if (!opp) return;
      if (p.detailOpen) p.onOpen(opp.id);
      else p.onPin(opp.id);
    };
    const onDblClick = (e: MouseEvent) => {
      const p = live.current;
      if (p.hero) return;
      const h = hitAt(e);
      if (!h) {
        reset();
        return;
      }
      if (h.kind !== "ans") return;
      const opp = p.answer?.opportunities.find((o) => o.members.some((m) => m.id === h.id));
      if (opp) p.onOpen(opp.id);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("click", onClick);
    el.addEventListener("dblclick", onDblClick);
    return () => {
      wake.current = null;
      resetView.current = null;
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("click", onClick);
      el.removeEventListener("dblclick", onDblClick);
    };
  }, [meta, reduce, t, names]);

  const list = answer?.opportunities ?? [];
  const active = list.find((o) => o.id === activeId) ?? null;
  const place = active ? list.indexOf(active) + 1 : 0;
  // the scene legend names what stands on the socle
  const anchor = answer?.anchor ?? null;
  const anchorTalent = anchor?.type === "talent" ? meta.talents.find((x) => x.id === anchor.id) : undefined;
  const anchorDiv = anchorTalent ? meta.divisions.findIndex((d) => d.id === anchorTalent.divisionId) : -1;

  return (
    <div ref={wrap} className="absolute inset-0">
      <svg ref={svg} aria-hidden className="pointer-events-auto absolute inset-0 size-full touch-none [&_*]:pointer-events-none" />
      {viewChanged && !hero && (
        <div className="absolute top-5 right-6">
          <Button size="sm" variant="secondary" onClick={() => resetView.current?.()} title={`${t("disc.resetView")} (0)`}>
            <RotateCcw aria-hidden className="size-3.5" />
            {t("disc.resetView")}
          </Button>
        </div>
      )}
      {answer && !hero && (
        <div ref={legend} className="pointer-events-none absolute top-6 right-6 left-6 flex flex-col gap-3">
          <p className="flex min-w-0 items-center gap-2 text-xs whitespace-nowrap text-text-muted">
            <span className="text-text-subtle">{t("disc.centre")}</span>
            {anchor ? (
              <>
                {anchorDiv >= 0 && <span aria-hidden className="size-2 rounded-full" style={{ background: divisionVar(anchorDiv) }} />}
                <span>{names.enumLabel("anchorType", anchor.type)}</span>
                <span className="min-w-0 truncate text-base font-semibold text-text">{anchor.name}</span>
              </>
            ) : (
              <span className="text-base font-semibold text-text">{t("disc.question")}</span>
            )}
          </p>
          <p className="text-xs text-text-subtle">{t("disc.key")}</p>
          {active && (
            <div className="pointer-events-auto flex h-8 min-w-0 items-center gap-3 self-start text-xs whitespace-nowrap text-text-muted">
              <span className="tabular">{t("card.rank", { n: place })}</span>
              <span className="min-w-0 truncate text-base font-semibold text-text">{memberNames(active)}</span>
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
      )}
    </div>
  );
}
