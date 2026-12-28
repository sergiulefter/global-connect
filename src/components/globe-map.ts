import type { Portrait } from "./globe-portraits";
import type { Answer, Meta } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Names } from "@/i18n/sentences";
import type { Translate } from "@/app/providers";
import { divisionValue, themeValue } from "./division";

export type Point = { x: number; y: number; z: number };
export type Marker = Point & {
  id: string;
  kind: "talent" | "brand" | "project";
  name: string;
  type: string;
  color: string;
  size: number;
  external?: boolean;
  portrait?: Portrait;
  portraitAlpha?: number;
};
/**
 * What the Globe draws of an answer: every entry lights its members. The Ask
 * screen passes its Answer; the Edit screen passes its Proposals, each with
 * the Talents and Projects it touches.
 */
export type GlobeEntry = { id: string; project?: Opportunity["project"]; members: { id: string; name: string }[]; connectionPaths?: Opportunity["connectionPaths"] };
export type GlobeAnswer = { anchor?: Answer["anchor"]; opportunities: GlobeEntry[] };
export const tau = Math.PI * 2;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
const orbitRadius = 1.32;
const golden = (Math.sqrt(5) - 1) / 2;

function sphere(angle: number, y: number, radius = 1): Point {
  const horizontal = Math.sqrt(1 - y * y) * radius;
  return { x: horizontal * Math.sin(angle), y: y * radius, z: horizontal * Math.cos(angle) };
}

export function reachScale(reach: number | null) {
  return 0.8 + clamp(Math.log10(reach || 1) - 4, 0, 3) / 6;
}

// Separate low-discrepancy sequences for angle and enclosed volume avoid concentric shells.
function volumeRadius(i: number) {
  return Math.cbrt(0.015 + 0.96 * ((i + 1) * Math.SQRT2 % 1));
}

export function talentPosition(i: number, count: number, division: number, divisions: number) {
  const longitude = (division - 1 + ((i + 1) * golden % 1) * 0.94) * tau / divisions;
  return sphere(longitude, ((i + 0.5) / count - 0.5) * 1.91, volumeRadius(i + division * count));
}

export function catalogue(meta: Meta, names: Names, t: Translate) {
  const markers: Marker[] = [];
  const links: [string, string][] = [];
  const white = themeValue("--color-text");
  const stage = themeValue("--color-stage");
  const panel = themeValue("--color-panel");
  const mark = themeValue("--color-mark");
  const raised = themeValue("--color-raised");
  const lineStrong = themeValue("--color-line-strong");
  meta.divisions.forEach((division, d) => {
    const color = divisionValue(d);
    const talents = meta.talents.filter((v) => v.divisionId === division.id);
    talents.forEach((v, i) => {
      markers.push({
        ...talentPosition(i, talents.length, d, meta.divisions.length),
        kind: "talent", id: v.id, name: v.name, color, size: 7 * reachScale(v.reach),
        external: v.isExternal, type: names.enumLabel("talentType", v.type),
      });
    });
  });
  const byId = new Map(markers.map((m) => [m.id, m]));
  meta.projects.forEach((p, i) => {
    const point = sphere(i * golden * tau, (i + 0.5) * 2 / meta.projects.length - 1, volumeRadius(i));
    const participants = p.talentIds.map((id) => byId.get(id)).filter((m) => m !== undefined);
    for (const axis of ["x", "y", "z"] as const) {
      if (!participants.length) break;
      const centre = participants.reduce((sum, m) => sum + m[axis], 0) / participants.length;
      point[axis] = point[axis] * 0.69 + centre * 0.31;
    }
    markers.push({
      ...point,
      kind: "project", id: p.id, name: names.title(p.id).short, color: white, size: 3.6,
      type: names.enumLabel("projectType", p.type),
    });
    for (const id of p.talentIds) links.push([p.id, id]);
    if (p.brandId) links.push([p.id, p.brandId]);
  });
  const orbit = (a: number) => sphere(a, 0, orbitRadius);
  meta.brands.forEach((b, i) => {
    markers.push({
      ...orbit(tau * (i + 0.25) / meta.brands.length),
      kind: "brand", id: b.id, name: b.name, color: white, size: 5, type: t("enum.anchorType.brand"),
    });
  });
  const colors = new Map(markers.map((m) => [m.id, m.color]));
  const orbitPoints = Array.from({ length: 241 }, (_, i) => orbit(i * tau / 240));
  return { markers, links, colors, white, stage, panel, raised, mark, lineStrong, orbitPoints };
}
export type Catalogue = ReturnType<typeof catalogue>;

// Regular rows deform together so that the surface is legible even between markers.
export function shell({ rows = 100, columns = 196, waveHeight = 0.075 } = {}) {
  const points: Point[] = [];
  for (let row = 1; row < rows; row++) {
    const latitude = (row / rows - 0.5) * Math.PI;
    const count = Math.round(columns * Math.cos(latitude));
    for (let i = 0; i < count; i++) {
      const a = i * tau / count;
      const wave = waveHeight * Math.sin(4 * a + latitude * 6) * Math.cos(latitude);
      points.push(sphere(a, Math.sin(latitude + wave)));
    }
  }
  return points;
}

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const initialCamera = () => ({ yaw: -0.14, pitch: -0.32, zoom: 1, x: 0, y: 0 });
export type Camera = ReturnType<typeof initialCamera>;

const roll = -0.34;

export function projection(width: number, height: number, camera: Camera, hero: boolean, centerX = 0.5) {
  const { yaw, pitch, zoom } = camera;
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
  const unit = Math.max(1, hero ? Math.min(width * 0.52, height * 0.46) : Math.min(width * 0.34, height * 0.424));
  const radius = unit * zoom;
  const cx = width * centerX + camera.x * unit;
  const cyScreen = height * (hero ? 0.5 : 0.51) + camera.y * unit;
  // Crossfade the dotted shell and Project links over the first two zoom steps.
  const t = clamp((zoom - 1) / 0.8, 0, 1);
  const interior = t * t * (3 - 2 * t);
  // Move the focal plane through the volume as the camera approaches.
  const travel = Math.min(1, (zoom - 1) / 2);
  const lens = 0.18 + travel * 0.44;
  const focus = 0.56 - travel * 1.05 - Math.max(0, zoom - 3) * 0.35;
  const perspective = (z: number) => 1 / (1 - z * lens);
  const clarity = (z: number) => {
    const distance = z - focus;
    return Math.exp(-(distance ** 2) * (distance > 0 ? 1 + travel * 4 : 1.35));
  };
  // Shell dots reuse a scratch point and skip perspective on the far side.
  // Catalogue markers on that side must still be projected for ranked results.
  function projectInto(p: Point, out: Point, frontOnly: boolean) {
    const z = p.z * cy - p.x * sy;
    const depth = p.y * sp + z * cp;
    if (frontOnly && depth < lens) return false;
    const x = p.x * cy + p.z * sy;
    const y = p.y * cp - z * sp;
    const scale = radius * perspective(depth);
    out.x = cx + (x * cr - y * sr) * scale;
    out.y = cyScreen + (y * cr + x * sr) * scale;
    out.z = depth;
    return true;
  }
  function project(p: Point) {
    const out = { x: 0, y: 0, z: 0 };
    projectInto(p, out, false);
    return out;
  }
  // Beyond the furthest Brand, even the most distant links leave the focal range.
  const visibility = focus < -1 ? clarity(-1) : 1;
  const pastGlobe = focus < -orbitRadius && clarity(-orbitRadius) < 0.055;
  return { project, projectInto, clarity, perspective, lens, width, height, radius, yaw, pitch, cx, cy: cyScreen, zoom, interior, visibility, pastGlobe };
}
export type Projection = ReturnType<typeof projection>;

// Keep seasonal intent separate from the Query so it never changes the ranking.
export function seasonName(text: string, project: string) {
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const question = plain(text);
  if (!/\b(urmatorul sezon|sezonul urmator|next season)\b/.test(question)) return null;
  const short = project.split(":")[0].trim();
  return short && question.includes(plain(short)) && !question.includes(plain(project)) ? short : project;
}
