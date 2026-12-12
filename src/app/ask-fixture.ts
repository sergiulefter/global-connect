/*
  TEMPORARY. Delete when src/shared (Zod schemas, Query defaults) and the
  API routes exist. Until then the Ask screen runs on this file:
  - the types copy the shapes of api.md, query-spec.md and engine.md, so the
    switch to the shared schemas is a change of imports;
  - runFixture() is a simplified reading of engine.md over data/seed, so the
    interface can be designed on realistic answers. It is not the Engine:
    no restrictions, no brand category conflicts, no returning-guests rule.
*/
import audienceSegments from "../../data/seed/audienceSegments.json";
import brandCategories from "../../data/seed/brandCategories.json";
import brandAudiences from "../../data/seed/brandAudiences.json";
import brands from "../../data/seed/brands.json";
import divisions from "../../data/seed/divisions.json";
import exclusivities from "../../data/seed/exclusivities.json";
import genres from "../../data/seed/genres.json";
import projectAudiences from "../../data/seed/projectAudiences.json";
import projectGenres from "../../data/seed/projectGenres.json";
import projectPlatforms from "../../data/seed/projectPlatforms.json";
import projectRoles from "../../data/seed/projectRoles.json";
import projectSkills from "../../data/seed/projectSkills.json";
import projectTalents from "../../data/seed/projectTalents.json";
import projects from "../../data/seed/projects.json";
import skills from "../../data/seed/skills.json";
import talentAudiences from "../../data/seed/talentAudiences.json";
import talentGenres from "../../data/seed/talentGenres.json";
import talentPlatforms from "../../data/seed/talentPlatforms.json";
import talentRoles from "../../data/seed/talentRoles.json";
import talentSkills from "../../data/seed/talentSkills.json";
import talents from "../../data/seed/talents.json";
import unavailability from "../../data/seed/unavailability.json";

/* ------------------------------ types ------------------------------ */

export const ANCHOR_TYPES = ["talent", "project", "brand", "genre", "segment"] as const;
export type AnchorType = (typeof ANCHOR_TYPES)[number];
export type ResultType = "people" | "groups";
export const GOALS = ["new_audience", "similar_audience", "balanced"] as const;
export type Goal = (typeof GOALS)[number];
export const COLLABORATIONS = ["any", "never_worked", "worked_before"] as const;
export type Collaboration = (typeof COLLABORATIONS)[number];
export const TALENT_TYPES = ["singer", "youtuber", "tiktoker", "producer", "actor", "director", "host"] as const;
export const PROJECT_TYPES = ["song", "music_video", "video_series", "episode", "festival", "live_show", "film", "brand_campaign"] as const;
export const ROLES = ["lead", "featured", "host", "co_host", "guest", "comedian", "mentor", "challenge_maker", "producer", "director"] as const;
export const PLATFORMS = ["youtube", "tiktok", "instagram", "tv", "live"] as const;
export const ENERGY_LEVELS = ["low", "medium", "high"] as const;
export const COMMUNICATION_STYLES = ["serious", "comic", "mixed"] as const;
export type TalentType = (typeof TALENT_TYPES)[number];
export type ProjectType = (typeof PROJECT_TYPES)[number];
export type Role = (typeof ROLES)[number];
export type Platform = (typeof PLATFORMS)[number];
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];
export type CommunicationStyle = (typeof COMMUNICATION_STYLES)[number];

export interface Query {
  anchorType: AnchorType | null;
  anchorId: string | null;
  resultType: ResultType;
  groupSize: 2 | 3;
  periodStart: string | null;
  periodEnd: string | null;
  goal: Goal;
  collaboration: Collaboration;
  differentDivisions: boolean;
  includeExternal: boolean;
  talentTypes: TalentType[];
  divisionIds: string[];
  genreIds: string[];
  audienceSegmentIds: string[];
  skillIds: string[];
  roles: Role[];
  platforms: Platform[];
  energyLevels: EnergyLevel[];
  communicationStyles: CommunicationStyle[];
  projectType: ProjectType | null;
  budget: number | null;
  excludeTalentIds: string[];
  limit: number;
}

export interface NamedRo {
  id: string;
  nameRo: string;
  nameEn: string;
}

export interface Meta {
  dataVersion: number;
  talents: { id: string; name: string; type: TalentType; divisionId: string; isExternal: boolean }[];
  projects: { id: string; title: string; type: ProjectType; parentId: string | null }[];
  brands: { id: string; name: string; categoryId: string }[];
  divisions: { id: string; name: string }[];
  genres: NamedRo[];
  skills: NamedRo[];
  brandCategories: NamedRo[];
  audienceSegments: (NamedRo & { ageBand: string; geography: string; interestRo: string; interestEn: string })[];
  pendingProposalCount: number;
}

export interface Member {
  id: string;
  name: string;
  type: TalentType;
  divisionId: string;
  divisionName: string;
  isExternal: boolean;
  reach: number | null;
  reachTrend: "rising" | "stable" | "falling" | null;
  energyLevel: string | null;
  energyType: string | null;
  communicationStyle: string | null;
  fee: number | null;
}

export const COMPONENTS = ["audience", "connection", "skills", "roles", "genre", "experience", "platform", "home"] as const;
export type Component = (typeof COMPONENTS)[number];
export const MAX_POINTS: Record<Component, number> = {
  audience: 25,
  connection: 20,
  skills: 15,
  roles: 15,
  genre: 10,
  experience: 5,
  platform: 5,
  home: 5,
};

export interface Reason {
  component: Component;
  points: number;
  maxPoints: number;
  applicable: boolean;
  params: Record<string, string | number | string[]>;
}

export interface ConnectionPath {
  fromId: string;
  toId: string;
  distance: 1 | 2 | null;
  viaTalentId: string | null;
  projectIds: string[];
}

export type RiskCode = "over_budget" | "brand_category_conflict" | "reach_gap" | "recent_collaboration";
export type UnknownCode = "audience_missing" | "fee_missing" | "availability_not_checked";
export interface Risk {
  code: RiskCode;
  params: Record<string, string | number | string[]>;
}
export interface Unknown {
  code: UnknownCode;
  params: Record<string, string>;
}

export interface Opportunity {
  id: string;
  score: number;
  members: Member[];
  fitsRoles: Role[];
  reasons: Reason[];
  connectionPaths: ConnectionPath[];
  audienceExpansion: { talentId: string; segmentIds: string[] }[];
  risks: Risk[];
  unknowns: Unknown[];
}

export interface Answer {
  query: Query;
  dataVersion: number;
  warnings: string[];
  hidden: { unavailable: number; exclusivity: number; restriction: number };
  anchor: { type: AnchorType; id: string; name: string } | null;
  opportunities: Opportunity[];
}

export interface Pitch {
  title: string;
  text: string;
  nextSteps: string[];
}

/* ------------------------------ defaults ------------------------------ */

export function defaultQuery(anchorType: AnchorType | null = null, anchorId: string | null = null): Query {
  return {
    anchorType,
    anchorId,
    resultType: anchorType ? "people" : "groups",
    groupSize: 2,
    periodStart: null,
    periodEnd: null,
    goal: anchorType === "project" || anchorType === "brand" || anchorType === "segment" ? "similar_audience" : "balanced",
    collaboration: "any",
    differentDivisions: false,
    includeExternal: true,
    talentTypes: [],
    divisionIds: [],
    genreIds: [],
    audienceSegmentIds: [],
    skillIds: [],
    roles: [],
    platforms: [],
    energyLevels: [],
    communicationStyles: [],
    projectType: null,
    budget: null,
    excludeTalentIds: [],
    limit: 10,
  };
}

export function withDefaults(partial: Partial<Query>): Query {
  const base = defaultQuery(partial.anchorType ?? null, partial.anchorId ?? null);
  return { ...base, ...partial };
}

/* ------------------------------ meta ------------------------------ */

export const FIXTURE_META: Meta = {
  dataVersion: 1,
  talents: talents.map((t) => ({
    id: t.id,
    name: t.name,
    type: t.type as TalentType,
    divisionId: t.divisionId,
    isExternal: t.isExternal,
  })),
  projects: projects.map((p) => ({ id: p.id, title: p.title, type: p.type as ProjectType, parentId: p.parentId })),
  brands: brands.map((b) => ({ id: b.id, name: b.name, categoryId: b.categoryId })),
  divisions,
  genres,
  skills,
  brandCategories,
  audienceSegments,
  pendingProposalCount: 0,
};

/* --------------------------- simplified engine --------------------------- */

const TODAY = "2026-12-13";
const group = <T, K extends string>(rows: T[], key: (r: T) => string, val: (r: T) => K) => {
  const m = new Map<string, Set<K>>();
  for (const r of rows) {
    const k = key(r);
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(val(r));
  }
  return (id: string) => m.get(id) ?? new Set<K>();
};
const tSeg = group(talentAudiences, (r) => r.talentId, (r) => r.segmentId);
const tGen = group(talentGenres, (r) => r.talentId, (r) => r.genreId);
const tPlat = group(talentPlatforms, (r) => r.talentId, (r) => r.platform);
const tSkill = group(talentSkills, (r) => r.talentId, (r) => r.skillId);
const tRole = group(talentRoles, (r) => r.talentId, (r) => r.role);
const tProj = group(projectTalents, (r) => r.talentId, (r) => r.projectId);
const pTal = group(projectTalents, (r) => r.projectId, (r) => r.talentId);
const pSeg = group(projectAudiences, (r) => r.projectId, (r) => r.segmentId);
const pGen = group(projectGenres, (r) => r.projectId, (r) => r.genreId);
const pPlat = group(projectPlatforms, (r) => r.projectId, (r) => r.platform);
const pSkill = group(projectSkills, (r) => r.projectId, (r) => r.skillId);
const pRole = group(projectRoles, (r) => r.projectId, (r) => r.role);
const bSeg = group(brandAudiences, (r) => r.brandId, (r) => r.segmentId);
const projectById = new Map(projects.map((p) => [p.id, p]));
const talentById = new Map(talents.map((t) => [t.id, t]));
const divisionName = new Map(divisions.map((d) => [d.id, d.name]));

const inter = <T>(a: Set<T>, b: Set<T>) => [...a].filter((x) => b.has(x));
const jac = <T>(a: Set<T>, b: Set<T>) => {
  const u = new Set([...a, ...b]).size;
  return u === 0 ? 0 : inter(a, b).length / u;
};
const roundHalfUp = (x: number) => Math.floor(x + 0.5 + 1e-9);
const shared = (a: string, b: string) => inter(tProj(a), tProj(b));
const recent = (ids: string[]) =>
  [...ids].sort((x, y) => {
    const dx = projectById.get(x)?.startDate ?? "";
    const dy = projectById.get(y)?.startDate ?? "";
    return dx === dy ? x.localeCompare(y) : dy.localeCompare(dx);
  })[0];

function path(a: string, b: string): ConnectionPath {
  const s = shared(a, b);
  if (s.length) return { fromId: a, toId: b, distance: 1, viaTalentId: null, projectIds: [recent(s)] };
  let best: { id: string; n: number } | null = null;
  for (const t of talents) {
    if (t.id === a || t.id === b) continue;
    const sa = shared(a, t.id).length;
    const sb = shared(b, t.id).length;
    if (sa && sb && (!best || sa + sb > best.n || (sa + sb === best.n && t.id < best.id))) best = { id: t.id, n: sa + sb };
  }
  if (best)
    return {
      fromId: a,
      toId: b,
      distance: 2,
      viaTalentId: best.id,
      projectIds: [recent(shared(a, best.id)), recent(shared(best.id, b))],
    };
  return { fromId: a, toId: b, distance: null, viaTalentId: null, projectIds: [] };
}

function member(id: string): Member {
  const t = talentById.get(id)!;
  return {
    id: t.id,
    name: t.name,
    type: t.type as TalentType,
    divisionId: t.divisionId,
    divisionName: divisionName.get(t.divisionId) ?? "",
    isExternal: t.isExternal,
    reach: t.reach,
    reachTrend: t.reachTrend as Member["reachTrend"],
    energyLevel: t.energyLevel,
    energyType: t.energyType,
    communicationStyle: t.communicationStyle,
    fee: t.fee,
  };
}

interface Target {
  segments: Set<string> | null;
  genres: Set<string> | null;
  platforms: Set<string> | null;
  skills: Set<string> | null;
  roles: Set<string> | null;
  team: string[];
  brandId: string | null;
  projectType: string | null;
  budget: number | null;
  anchorProjectId: string | null;
  anchorTalentId: string | null;
}

function buildTarget(q: Query): Target {
  const t: Target = {
    segments: null,
    genres: null,
    platforms: null,
    skills: null,
    roles: null,
    team: [],
    brandId: null,
    projectType: null,
    budget: null,
    anchorProjectId: null,
    anchorTalentId: null,
  };
  const id = q.anchorId ?? "";
  if (q.anchorType === "talent") {
    Object.assign(t, { segments: tSeg(id), genres: tGen(id), platforms: tPlat(id), team: [id], anchorTalentId: id });
  } else if (q.anchorType === "project") {
    const p = projectById.get(id);
    Object.assign(t, {
      segments: pSeg(id),
      genres: pGen(id),
      platforms: pPlat(id),
      skills: pSkill(id).size ? pSkill(id) : null,
      roles: pRole(id).size ? pRole(id) : null,
      team: [...pTal(id)],
      brandId: p?.brandId ?? null,
      projectType: p?.type ?? null,
      budget: p?.budget ?? null,
      anchorProjectId: id,
    });
  } else if (q.anchorType === "brand") {
    Object.assign(t, { segments: bSeg(id), brandId: id, projectType: "brand_campaign" });
  } else if (q.anchorType === "genre") {
    t.genres = new Set([id]);
  } else if (q.anchorType === "segment") {
    t.segments = new Set([id]);
  }
  if (q.projectType) t.projectType = q.projectType;
  if (q.budget != null) t.budget = q.budget;
  return t;
}

const overlaps = (s: string, e: string, ps: string, pe: string) => s <= pe && e >= ps;

interface Side {
  id: string | null;
  segments: Set<string> | null;
  genres: Set<string> | null;
  platforms: Set<string> | null;
  isTalent: boolean;
}

function componentValues(a: string, other: Side, q: Query, target: Target, groups: boolean) {
  const v: Record<Component, { value: number; applicable: boolean }> = {} as never;
  const segA = tSeg(a);
  if (!other.segments) v.audience = { value: 0.5, applicable: false };
  else if (segA.size === 0) v.audience = { value: 0.5, applicable: true };
  else {
    const j = jac(segA, other.segments);
    const val = q.goal === "new_audience" ? 1 - j : q.goal === "similar_audience" ? j : 1 - Math.abs(2 * j - 1);
    v.audience = { value: val, applicable: true };
  }
  if (!groups && target.team.length === 0) v.connection = { value: 0.5, applicable: false };
  else {
    const ids = groups ? [other.id!] : target.team;
    const d = Math.min(...ids.map((b) => path(a, b).distance ?? 9));
    v.connection = { value: d === 1 ? 0.6 : d === 2 ? 1 : 0.2, applicable: true };
  }
  if (groups || !target.skills) v.skills = { value: 0.5, applicable: false };
  else v.skills = { value: inter(tSkill(a), target.skills).length / target.skills.size, applicable: true };
  if (groups || !target.roles) v.roles = { value: 0.5, applicable: false };
  else v.roles = { value: inter(tRole(a), target.roles).length ? 1 : 0, applicable: true };
  const genA = tGen(a);
  if (!other.genres) v.genre = { value: 0.5, applicable: false };
  else if (genA.size === 0) v.genre = { value: 0.5, applicable: true };
  else if (other.isTalent) {
    const j = jac(genA, other.genres);
    v.genre = { value: j === 0 ? 0.3 : j === 1 ? 0.6 : 1, applicable: true };
  } else v.genre = { value: inter(genA, other.genres).length / other.genres.size, applicable: true };
  if (!target.projectType) v.experience = { value: 0.5, applicable: false };
  else {
    const has = [...tProj(a)].some((p) => p !== target.anchorProjectId && projectById.get(p)?.type === target.projectType);
    v.experience = { value: has ? 1 : 0, applicable: true };
  }
  const platA = tPlat(a);
  if (platA.size === 0 || !other.platforms || other.platforms.size === 0) v.platform = { value: 0.5, applicable: false };
  else v.platform = { value: inter(platA, other.platforms).length ? 1 : 0.3, applicable: true };
  v.home = { value: talentById.get(a)!.isExternal ? 0 : 1, applicable: true };
  return v;
}

function score(ids: string[], q: Query, target: Target): Opportunity {
  const groups = q.resultType === "groups";
  const pairs: [string, Side][] = [];
  if (groups) {
    for (let i = 0; i < ids.length; i++)
      for (let k = i + 1; k < ids.length; k++)
        pairs.push([ids[i], { id: ids[k], segments: tSeg(ids[k]), genres: tGen(ids[k]), platforms: tPlat(ids[k]), isTalent: true }]);
  } else {
    pairs.push([
      ids[0],
      { id: null, segments: target.segments, genres: target.genres, platforms: target.platforms, isTalent: q.anchorType === "talent" },
    ]);
  }
  const values = pairs.map(([a, o]) => componentValues(a, o, q, target, groups));
  const reasons: Reason[] = COMPONENTS.map((c) => {
    const mean = values.reduce((s, v) => s + v[c].value, 0) / values.length;
    const applicable = values.some((v) => v[c].applicable);
    return { component: c, points: roundHalfUp(MAX_POINTS[c] * mean), maxPoints: MAX_POINTS[c], applicable, params: {} };
  });
  const byC = (c: Component) => reasons.find((r) => r.component === c)!;

  // params
  const segSets = ids.map(tSeg);
  if (groups) {
    const all = new Set(segSets.flatMap((s) => [...s]));
    const common = [...all].filter((s) => segSets.every((x) => x.has(s)));
    byC("audience").params = { goal: q.goal, sharedCount: common.length, totalCount: all.size };
  } else {
    const other = target.segments ?? new Set<string>();
    byC("audience").params = {
      goal: q.goal,
      sharedCount: inter(segSets[0], other).length,
      totalCount: new Set([...segSets[0], ...other]).size,
    };
  }
  let connectionPaths: ConnectionPath[] = [];
  if (groups) {
    for (let i = 0; i < ids.length; i++) for (let k = i + 1; k < ids.length; k++) connectionPaths.push(path(ids[i], ids[k]));
  } else if (target.team.length) {
    const ps = target.team.map((b) => path(ids[0], b));
    ps.sort((x, y) => (x.distance ?? 9) - (y.distance ?? 9) || x.toId.localeCompare(y.toId));
    connectionPaths = [ps[0]];
  }
  byC("connection").params = {
    directPairs: connectionPaths.filter((p) => p.distance === 1).length,
    viaPairs: connectionPaths.filter((p) => p.distance === 2).length,
    unconnectedPairs: connectionPaths.filter((p) => p.distance === null).length,
  };
  const matchedSkills = target.skills && !groups ? inter(tSkill(ids[0]), target.skills) : [];
  byC("skills").params = {
    matchedSkillIds: matchedSkills,
    missingSkillIds: target.skills && !groups ? [...target.skills].filter((s) => !matchedSkills.includes(s)) : [],
  };
  const fitsRoles = (target.roles && !groups ? inter(tRole(ids[0]), target.roles) : []) as Role[];
  byC("roles").params = { matchedRoles: fitsRoles };
  const genSets = ids.map(tGen);
  byC("genre").params = {
    sharedCount: groups
      ? [...genSets[0]].filter((g) => genSets.every((s) => s.has(g))).length
      : inter(genSets[0], target.genres ?? new Set()).length,
  };
  const withExp = ids.filter((a) =>
    [...tProj(a)].some((p) => p !== target.anchorProjectId && projectById.get(p)?.type === target.projectType),
  ).length;
  byC("experience").params = { projectType: target.projectType ?? "", withExperience: withExp, total: ids.length };
  const platSets = ids.map(tPlat);
  byC("platform").params = {
    sharedPlatforms: groups
      ? [...platSets[0]].filter((p) => platSets.every((s) => s.has(p)))
      : inter(platSets[0], target.platforms ?? new Set()),
  };
  byC("home").params = { internalCount: ids.filter((a) => !talentById.get(a)!.isExternal).length, total: ids.length };

  const audienceExpansion = groups
    ? ids.map((a, i) => ({
        talentId: a,
        segmentIds: [...segSets[i]].filter((s) => segSets.every((x, k) => k === i || !x.has(s))),
      }))
    : [{ talentId: ids[0], segmentIds: target.segments ? [...segSets[0]].filter((s) => !target.segments!.has(s)) : [] }];

  const risks: Risk[] = [];
  const payers = ids.filter((a) => a !== target.anchorTalentId);
  const totalFee = payers.reduce((s, a) => s + (talentById.get(a)!.fee ?? 0), 0);
  if (target.budget != null && totalFee > target.budget)
    risks.push({ code: "over_budget", params: { talentIds: payers, totalFee, budget: target.budget } });
  const compared: [string, string][] = groups
    ? connectionPaths.map((p) => [p.fromId, p.toId])
    : target.team.map((b) => [ids[0], b]);
  const yearAgo = `${Number(TODAY.slice(0, 4)) - 1}${TODAY.slice(4)}`;
  for (const [a, b] of compared) {
    const ra = talentById.get(a)!.reach;
    const rb = talentById.get(b)?.reach ?? null;
    if (ra && rb && Math.min(ra, rb) / Math.max(ra, rb) < 0.1) risks.push({ code: "reach_gap", params: { talentIds: [a, b] } });
    const rec = shared(a, b).filter((p) => {
      const d = projectById.get(p)?.startDate;
      return d && d >= yearAgo && d <= TODAY;
    });
    if (rec.length) risks.push({ code: "recent_collaboration", params: { talentIds: [a, b], projectId: recent(rec) } });
  }
  const unknowns: Unknown[] = [];
  for (const a of ids) if (tSeg(a).size === 0) unknowns.push({ code: "audience_missing", params: { talentId: a } });
  if (target.budget != null)
    for (const a of payers) if (talentById.get(a)!.fee == null) unknowns.push({ code: "fee_missing", params: { talentId: a } });
  if (!q.periodStart) unknowns.push({ code: "availability_not_checked", params: {} });

  return {
    id: groups ? [...ids].sort().join("+") : ids[0],
    score: reasons.reduce((s, r) => s + r.points, 0),
    members: ids.map(member),
    fitsRoles,
    reasons,
    connectionPaths,
    audienceExpansion,
    risks,
    unknowns,
  };
}

function anchorName(q: Query): string {
  const id = q.anchorId ?? "";
  if (q.anchorType === "talent") return talentById.get(id)?.name ?? id;
  if (q.anchorType === "project") return projectById.get(id)?.title ?? id;
  if (q.anchorType === "brand") return brands.find((b) => b.id === id)?.name ?? id;
  if (q.anchorType === "genre") return genres.find((g) => g.id === id)?.nameRo ?? id;
  if (q.anchorType === "segment") return audienceSegments.find((s) => s.id === id)?.nameRo ?? id;
  return "";
}

function combos(items: string[], k: number): string[][] {
  const out: string[][] = [];
  const rec = (start: number, acc: string[]) => {
    if (acc.length === k) return void out.push([...acc]);
    for (let i = start; i < items.length; i++) rec(i + 1, [...acc, items[i]]);
  };
  rec(0, []);
  return out;
}

export function runFixture(input: Query): Answer {
  const q = input;
  const target = buildTarget(q);
  const hidden = { unavailable: 0, exclusivity: 0, restriction: 0 };
  const anchor = q.anchorType && q.anchorId ? { type: q.anchorType, id: q.anchorId, name: anchorName(q) } : null;
  const base = { query: q, dataVersion: FIXTURE_META.dataVersion, anchor };

  const ps = q.periodStart ?? TODAY;
  const pe = q.periodEnd ?? TODAY;
  if (target.anchorTalentId && q.periodStart) {
    const busy = unavailability.some((u) => u.talentId === target.anchorTalentId && overlaps(u.startDate, u.endDate, ps, pe));
    if (busy) return { ...base, warnings: ["anchor_unavailable"], hidden, opportunities: [] };
  }

  const pass = (t: (typeof talents)[number]) => {
    const has = <T>(set: Set<T>, list: readonly T[]) => list.length === 0 || list.some((x) => set.has(x));
    if (q.talentTypes.length && !q.talentTypes.includes(t.type as TalentType)) return false;
    if (q.divisionIds.length && !q.divisionIds.includes(t.divisionId)) return false;
    if (!has(tGen(t.id), q.genreIds)) return false;
    if (!has(tSeg(t.id), q.audienceSegmentIds)) return false;
    if (q.skillIds.some((s) => !tSkill(t.id).has(s))) return false;
    if (!has(tRole(t.id), q.roles)) return false;
    if (!has(tPlat(t.id), q.platforms)) return false;
    if (q.energyLevels.length && !q.energyLevels.includes(t.energyLevel as EnergyLevel)) return false;
    if (q.communicationStyles.length && !q.communicationStyles.includes(t.communicationStyle as CommunicationStyle)) return false;
    if (q.anchorType === "genre" && !tGen(t.id).has(q.anchorId!)) return false;
    if (q.anchorType === "segment" && !tSeg(t.id).has(q.anchorId!)) return false;
    return true;
  };

  const candidates: string[] = [];
  for (const t of talents) {
    if (t.id === target.anchorTalentId) continue;
    if (target.anchorProjectId && pTal(target.anchorProjectId).has(t.id)) continue;
    if (q.excludeTalentIds.includes(t.id)) continue;
    if (!q.includeExternal && t.isExternal) continue;
    if (!pass(t)) continue;
    if (q.periodStart && unavailability.some((u) => u.talentId === t.id && overlaps(u.startDate, u.endDate, ps, pe))) {
      hidden.unavailable++;
      continue;
    }
    if (target.brandId) {
      const cat = brands.find((b) => b.id === target.brandId)?.categoryId;
      const blocked = exclusivities.some(
        (e) =>
          e.talentId === t.id &&
          e.brandId !== target.brandId &&
          brands.find((b) => b.id === e.brandId)?.categoryId === cat &&
          overlaps(e.startDate, e.endDate, ps, pe),
      );
      if (blocked) {
        hidden.exclusivity++;
        continue;
      }
    }
    candidates.push(t.id);
  }

  let sets: string[][];
  if (q.resultType === "people") sets = candidates.map((c) => [c]);
  else if (target.anchorTalentId) sets = combos(candidates, q.groupSize - 1).map((c) => [target.anchorTalentId!, ...c]);
  else sets = combos(candidates, q.groupSize);

  if (q.resultType === "groups") {
    sets = sets.filter((s) => {
      const pairs = combos(s, 2);
      if (q.collaboration === "never_worked" && pairs.some(([a, b]) => shared(a, b).length)) return false;
      if (q.collaboration === "worked_before" && !pairs.some(([a, b]) => shared(a, b).length)) return false;
      if (q.differentDivisions && new Set(s.map((a) => talentById.get(a)!.divisionId)).size < s.length) return false;
      return true;
    });
  }

  const opportunities = sets
    .map((s) => score(s, q, target))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, q.limit);

  return { ...base, warnings: [], hidden, opportunities };
}

/* ------------------------------ AI stand-ins ------------------------------ */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Stand-in for POST /api/ai/interpret: recognises the demo questions only. */
export function interpretFixture(text: string): { query: Query; warnings: { code: string; params: { name: string } }[] } {
  const t = norm(text);
  if (t.includes("trei") || t.includes("three")) {
    return {
      query: withDefaults({
        resultType: "groups",
        groupSize: 3,
        differentDivisions: true,
        collaboration: "never_worked",
        projectType: "video_series",
        goal: "balanced",
      }),
      warnings: [],
    };
  }
  if (t.includes("brizzo")) {
    return { query: withDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz" }), warnings: [] };
  }
  const project = projects.find((p) => t.includes(norm(p.title).split(" cu ")[0]));
  if (project) {
    return {
      query: withDefaults({
        anchorType: "project",
        anchorId: project.id,
        periodStart: t.includes("luna viitoare") || t.includes("next month") ? "2027-01-01" : null,
        periodEnd: t.includes("luna viitoare") || t.includes("next month") ? "2027-01-31" : null,
        roles: t.includes("invitat") || t.includes("guest") ? ["guest"] : [],
      }),
      warnings: [],
    };
  }
  const talent = talents.find((x) => t.includes(norm(x.name)));
  if (talent) return { query: withDefaults({ anchorType: "talent", anchorId: talent.id }), warnings: [] };
  return { query: withDefaults({}), warnings: [] };
}

/** Stand-in for POST /api/ai/pitch. */
export function pitchFixture(o: Opportunity, lang: "ro" | "en"): Pitch {
  const names = o.members.map((m) => m.name).join(lang === "ro" ? " și " : " and ");
  return lang === "ro"
    ? {
        title: `${names}, o alegere care aduce public nou`,
        text: `${names} se potrivește cu tonul formatului și aduce un public pe care formatul încă nu îl atinge. Legătura prin colaboratori comuni face primul contact ușor.`,
        nextSteps: ["Verifică disponibilitatea pentru ianuarie", "Discută onorariul cu managementul", "Propune o temă de episod"],
      }
    : {
        title: `${names}, a pick that brings new audience`,
        text: `${names} fits the tone of the format and brings an audience the format does not reach yet. A shared collaborator makes the first contact easy.`,
        nextSteps: ["Check availability for January", "Discuss the fee with management", "Propose an episode theme"],
      };
}
