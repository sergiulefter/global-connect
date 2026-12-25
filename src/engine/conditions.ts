import type { Condition } from "../shared/condition";
import type { Role } from "../shared/enums";
import type { Query } from "../shared/query";
import { evidenceUrl, type Facts } from "../shared/opportunity";
import type { DataIndex } from "./indexData";
import { creditCount, credits } from "./historyCredits";
import { experienceProof, experienceCondition } from "./projectExperience";
export { inWindow, historyEnd, missingCampaignHistory } from "./historyCredits";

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
    let accepted: Evidence[] | undefined = evidence && [];
    let unknown = false;
    let passed = false;
    for (const part of children) {
      const value = evaluate(id, part, index, accepted, negated, assignedRole);
      if (value === null) unknown = true;
      if (all && value === false) return false;
      if (value) passed = true;
    }
    if ((all || !passed) && unknown) return null;
    if ("and" in condition && !(negated && passed)) {
      const proof = experienceProof(id, condition, index);
      if (proof === false) return negated;
      if (proof && accepted) {
        for (const projectId of proof.competitions) accepted.push({ projectId });
        const { common } = proof;
        if (common) accepted = accepted.filter(item => !("projectId" in item) || common.has(item.projectId));
      }
    }
    if (!all && !passed) return false;
    if (accepted) evidence?.push(...accepted);
    return true;
  }
  if ("history" in condition) {
    const h = condition.history;
    if (h.withTalentId === id) return null;
    const keys = credits(id, h, index);
    const min = h.min ?? (h.max === undefined ? 1 : 0);
    const count = creditCount(keys, h, index, id);
    const within = count >= min && (h.max === undefined || count <= h.max);
    if (within === negated) return false;
    if (evidence) for (const projectId of keys) {
      if (h.countBy) {
        for (const other of index.teamOn(projectId)) {
          if (other !== id) evidence.push({ projectId, withTalentId: other });
        }
      } else evidence.push({ projectId, withTalentId: h.withTalentId });
    }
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
  const condition = experienceCondition(query);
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
    ...(query.condition && "history" in query.condition && query.condition.history.countBy && {
      collaboratorCount: new Set(credits.flatMap(c => c.collaborators.map(t => t.talentId))).size,
    }),
    skillIds: [...skills].filter((id) => index.skillsOf(talentId).has(id)),
    audienceSegmentIds: [...segments].filter((id) => index.segmentsOf(talentId).has(id)),
  };
}
