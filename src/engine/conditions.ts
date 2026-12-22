import { leaves, type Condition, type HistoryFilter } from "../shared/condition";
import type { Role } from "../shared/enums";
import type { Query } from "../shared/query";
import { evidenceUrl, type Facts } from "../shared/opportunity";
import type { DataIndex } from "./indexData";

function inScope(key: string, h: HistoryFilter, index: DataIndex) {
  if (!h.projectId) return true;
  if (key === h.projectId) return h.scope !== "descendants";
  return h.scope !== "self" && index.history.ancestors(key).has(h.projectId);
}

export function historyEnd(key: string, index: DataIndex) {
  const p = index.project(key);
  const end = p.endDate ?? (p.status === "active" ? index.today : p.startDate);
  return end < index.today ? end : index.today;
}

/** Campaign coverage and individual credits must use the same Project window. */
export function inWindow(key: string, h: HistoryFilter, index: DataIndex) {
  const p = index.project(key);
  if (!inScope(key, h, index) || !index.history.realized(key)) return false;
  if (h.status && p.status !== h.status) return false;
  if (h.brandId && p.brandId !== h.brandId) return false;
  if (h.from && h.from > historyEnd(key, index)) return false;
  return !h.to || p.startDate <= h.to;
}

/** A missing campaign catalogue cannot support either side of an absence test. */
export function missingCampaignHistory(condition: Condition, index: DataIndex) {
  return leaves(condition).some((leaf) => {
    if (!("history" in leaf)) return false;
    const h = leaf.history;
    if (!(h.brandId || h.types?.includes("brand_campaign"))) return false;
    return !index.campaignIds.some((id) => inWindow(id, h, index));
  });
}

function credits(id: string, h: HistoryFilter, index: DataIndex) {
  const { history } = index;
  const keys = [...index.projectsOf(id)].filter((key) => {
    const p = index.project(key);
    if (!inWindow(key, h, index)) return false;
    // A series roster or montage can answer "who was credited?", never "with whom?".
    if (h.withTalentId && (!index.teamOn(key).has(id) || !index.teamOn(key).has(h.withTalentId))) return false;
    if (h.link === "direct" && (!index.teamOn(key).has(id) || index.teamOn(key).size < 2)) return false;
    if (h.types && (history.compilation(key) || !h.types.includes(p.type))) return false;
    if (h.roles && !h.roles.includes(index.creditRole(key, id)!)) return false;
    if (h.withTalentId) {
      const role = index.creditRole(key, h.withTalentId);
      if (id === h.withTalentId || !role || (h.withRoles && !h.withRoles.includes(role))) return false;
    }
    if (h.link && history.lineup(key) !== (h.link === "lineup")) return false;
    return true;
  });
  // An archive entry establishes presence even without an identified episode.
  // Never let it inflate a count when searching across a series.
  const count = (h.min ?? 1) > 1 || (h.max ?? 0) > 0;
  if (!count || h.scope === "self" || (h.types && !h.types.includes("episode"))) return keys;
  return keys.filter((key) => {
    if (history.compilation(key)) return key === h.projectId;
    if (history.appearanceOnly(key, index.creditRole(key, id)!)) return false;
    // The host can also be listed on the series as a regular team member.
    return index.project(key).type !== "video_series" ||
      !keys.some((other) => history.ancestors(other).has(key) && index.project(other).type === "episode");
  });
}

type Evidence = { projectId: string; withTalentId?: string } | { skillId: string } | { segmentId: string };

/** Push negation down to each leaf so even a negated absence can show credits.
 * Unknown values remain unknown under either polarity. */
export function evaluate(
  id: string, condition: Condition, index: DataIndex, evidence?: Evidence[], negated = false, assignedRole?: Role,
): boolean | null {
  if ("not" in condition) return evaluate(id, condition.not, index, evidence, !negated, assignedRole);
  if ("and" in condition || "or" in condition) {
    const all = ("and" in condition) !== negated;
    const children = "and" in condition ? condition.and : condition.or;
    const accepted: Evidence[] | undefined = evidence && [];
    let unknown = false;
    let passed = false;
    for (const part of children) {
      const value = evaluate(id, part, index, accepted, negated, assignedRole);
      if (value === null) unknown = true;
      if (all && value === false) return false;
      if (value) passed = true;
    }
    if ((all || !passed) && unknown) return null;
    if (!all && !passed) return false;
    if (accepted) evidence?.push(...accepted);
    return true;
  }
  if ("history" in condition) {
    const h = condition.history;
    if (h.withTalentId === id) return null;
    const keys = credits(id, h, index);
    const min = h.min ?? (h.max === undefined ? 1 : 0);
    const within = keys.length >= min && (h.max === undefined || keys.length <= h.max);
    if (within === negated) return false;
    if (evidence) for (const projectId of keys) evidence.push({ projectId, withTalentId: h.withTalentId });
    return true;
  }
  // A positive casting Role binds the opening. Exclusions still apply to the whole profile.
  const value = assignedRole && !negated && condition.field === "roles"
    ? assignedRole === condition.value : profileValue(id, condition, index);
  if (value === null) return null;
  if (value === negated) return false;
  if (condition.field === "skillIds" && value) evidence?.push({ skillId: condition.value });
  if (condition.field === "audienceSegmentIds" && value) evidence?.push({ segmentId: condition.value });
  return true;
}

function profileValue(id: string, condition: Extract<Condition, { field: string }>, index: DataIndex) {
  const t = index.talent(id);
  const { field, value } = condition;
  switch (field) {
    case "gender": return t.gender == null ? null : t.gender === value;
    case "talentId": return id === value;
    case "talentTypes": return t.type === value;
    case "divisionIds": return t.divisionId === value;
    case "external": return t.isExternal === (value === "yes");
    case "genreIds": return index.genresOf(id).has(value);
    case "audienceSegmentIds": return index.segmentsOf(id).has(value);
    case "skillIds": return index.skillsOf(id).has(value);
    case "roles": return [...index.rolesOf(id)].some((item) => item === value);
    case "platforms": return [...index.platformsOf(id)].some((item) => item === value);
    case "energyLevels": return t.energyLevel === null ? null : t.energyLevel === value;
    case "communicationStyles": return t.communicationStyle === null ? null : t.communicationStyle === value;
  }
}

export function creditSources(source: string) {
  return [...new Set(source.split(";").map((s) => s.trim()).filter((s) =>
    /^https:\/\/\S+$/i.test(s) && evidenceUrl.safeParse(s).success))];
}

export function evidenceFor(talentId: string, query: Query, index: DataIndex): Facts[number] {
  const { condition } = query;
  const skills = new Set(query.skillIds);
  const segments = new Set(query.audienceSegmentIds);
  const keys = new Map<string, Set<string>>();
  const evidence: Evidence[] = [];
  if (condition) evaluate(talentId, condition, index, evidence);
  for (const item of evidence) {
    if ("projectId" in item) {
      const others = keys.get(item.projectId) ?? new Set<string>();
      if (item.withTalentId) others.add(item.withTalentId);
      keys.set(item.projectId, others);
    }
    if ("skillId" in item) skills.add(item.skillId);
    if ("segmentId" in item) segments.add(item.segmentId);
  }
  const credits = [...keys].map(([projectId, others]) => {
    const { type, startDate, source } = index.project(projectId);
    const collaborators = [...others].sort().map((id) => ({ talentId: id, role: index.creditRole(projectId, id)! }));
    // Source notes may contain other text. Only expose explicit HTTPS links.
    const sources = creditSources(source);
    const role = index.creditRole(projectId, talentId)!;
    const appearanceOnly = index.history.appearanceOnly(projectId, role);
    return { projectId, type, startDate, lineup: index.history.lineup(projectId),
      ...(appearanceOnly && { appearanceOnly }), role, collaborators, sources };
  }).sort((a, b) => b.startDate.localeCompare(a.startDate) || a.projectId.localeCompare(b.projectId));
  return {
    talentId, credits,
    skillIds: [...skills].filter((id) => index.skillsOf(talentId).has(id)),
    audienceSegmentIds: [...segments].filter((id) => index.segmentsOf(talentId).has(id)),
  };
}
