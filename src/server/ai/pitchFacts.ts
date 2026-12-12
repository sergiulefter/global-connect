import { isMessageKey, translate } from "../../i18n/translate";
import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import type { Reason, Risk } from "../../shared/opportunity";

// What the model is told about one Opportunity (docs/01-architecture/ai.md,
// Job 3): exactly the input the docs list, as lines of text. Names come from
// Active Data, never from the request, and no Fee, Budget, Reach or bio is
// among them: the model cannot repeat what it was never given.

/** A request that cannot become a Pitch, with the error code of api.md. */
export class PitchRefusal extends Error {
  constructor(
    readonly code: "invalid_request" | "not_found",
    message: string,
  ) {
    super(message);
  }
}

type Named = { id: string; nameRo: string; nameEn: string };

export function pitchFacts(body: PitchBody, data: ActiveData, today: string): string {
  const { opportunity, query, language } = body;
  const groups = query.resultType === "groups";

  /** The word for an enum value in the language of the Pitch; the value itself when there is none. */
  const word = (group: string, value: string | null): string | null => {
    const key = `enum.${group}.${value}`;
    return value === null ? null : isMessageKey(key) ? translate(language, key) : value;
  };
  const nameIn = (rows: Named[], kind: string) => (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (row === undefined) throw new PitchRefusal("invalid_request", `opportunity: ${kind} ${id} is not in Active Data`);
    return language === "ro" ? row.nameRo : row.nameEn;
  };
  const genre = nameIn(data.genres, "Genre");
  const segment = nameIn(data.audienceSegments, "Audience Segment");
  const skill = nameIn(data.skills, "Skill");
  const category = nameIn(data.brandCategories, "Brand Category");
  const talentName = (id: string) => {
    const talent = data.talents.find((t) => t.id === id);
    if (talent === undefined) throw new PitchRefusal("not_found", `Talent ${id} is not in Active Data`);
    return talent.name;
  };
  const record = <T extends { id: string }>(rows: T[], kind: string, id: string): T => {
    const row = rows.find((r) => r.id === id);
    if (row === undefined) throw new PitchRefusal("invalid_request", `opportunity: ${kind} ${id} is not in Active Data`);
    return row;
  };
  const listed = (items: (string | null)[]) => items.filter((item) => item !== null).join(", ") || "none";
  const linked = <T>(rows: T[], talentId: string, of: (row: T) => { talentId: string; id: string }) =>
    rows.map(of).filter((row) => row.talentId === talentId).map((row) => row.id);

  const members = opportunity.members.map(({ id }) => {
    const talent = data.talents.find((t) => t.id === id);
    if (talent === undefined) throw new PitchRefusal("not_found", `Talent ${id} is not in Active Data`);
    const division = record(data.divisions, "Division", talent.divisionId).name;
    return [
      `- ${talent.name}: ${word("talentType", talent.type)}; division ${division}; ${talent.isExternal ? "external, not signed to the group" : "signed to the group"}`,
      `  genres: ${listed(linked(data.talentGenres, id, (r) => ({ talentId: r.talentId, id: r.genreId })).map(genre))}`,
      `  audience segments: ${listed(linked(data.talentAudiences, id, (r) => ({ talentId: r.talentId, id: r.segmentId })).map(segment))}`,
      `  skills: ${listed(linked(data.talentSkills, id, (r) => ({ talentId: r.talentId, id: r.skillId })).map(skill))}`,
      `  persona: ${listed([word("energyLevel", talent.energyLevel), word("energyType", talent.energyType), word("communicationStyle", talent.communicationStyle)])}`,
    ].join("\n");
  });

  const reasonLine = (reason: Reason): string => {
    const head = `- ${reason.component}, ${reason.points} of ${reason.maxPoints} points:`;
    if (!reason.applicable) return `${head} not part of this question`;
    switch (reason.component) {
      case "audience":
        return `${head} audience segments in common: ${reason.params.sharedCount} of ${reason.params.totalCount}`;
      case "connection": {
        const c = reason.params;
        if (groups) return `${head} pairs that worked together: ${c.directPairs}; linked through a shared collaborator: ${c.viaPairs}; not linked: ${c.unconnectedPairs}`;
        if (c.directPairs > 0) return `${head} has already worked with the Anchor or its team`;
        if (c.viaPairs > 0) return `${head} has not worked with the Anchor or its team, but one shared collaborator links them`;
        return `${head} no link through shared projects`;
      }
      case "skills":
        return `${head} has: ${listed(reason.params.matchedSkillIds.map(skill))}; missing: ${listed(reason.params.missingSkillIds.map(skill))}`;
      case "roles":
        return `${head} can be: ${listed(reason.params.matchedRoles.map((role) => word("role", role)))}`;
      case "genre":
        return `${head} genres in common: ${reason.params.sharedCount}`;
      case "experience": {
        const type = word("projectType", reason.params.projectType);
        if (groups) return `${head} ${reason.params.withExperience} of ${reason.params.total} have done a project of type ${type}`;
        return `${head} ${reason.params.withExperience > 0 ? "has done" : "has not done"} a project of type ${type}`;
      }
      case "platform":
        return `${head} platforms in common: ${listed(reason.params.sharedPlatforms.map((platform) => word("platform", platform)))}`;
      case "home":
        if (groups) return `${head} ${reason.params.internalCount} of ${reason.params.total} signed to the group`;
        return `${head} ${reason.params.internalCount > 0 ? "signed to the group" : "external"}`;
    }
  };

  /** `over_budget` without its amounts: the model knows the Risk is there, and has no Fee or Budget to repeat. */
  const riskLine = (risk: Risk): string => {
    switch (risk.code) {
      case "over_budget":
        return "- over budget (the card shows it; never mention it or anything about money)";
      case "brand_category_conflict": {
        const brands = risk.params.brandIds.map((id) => record(data.brands, "Brand", id).name);
        return `- brand conflict in the category ${category(risk.params.categoryId)}: ${listed(risk.params.talentIds.map(talentName))} with ${listed(brands)}`;
      }
      case "reach_gap":
        return `- very different audience sizes: ${listed(risk.params.talentIds.map(talentName))}`;
      case "recent_collaboration":
        return `- worked together within the last year: ${listed(risk.params.talentIds.map(talentName))} on "${record(data.projects, "Project", risk.params.projectId).title}"`;
    }
  };

  const anchor = (): string => {
    const { anchorType: type, anchorId: id } = query;
    if (type === null || id === null) return "none";
    if (type === "talent") return `talent ${talentName(id)}`;
    if (type === "brand") return `brand ${record(data.brands, "Brand", id).name}`;
    if (type === "genre") return `genre ${genre(id)}`;
    if (type === "segment") return `audience segment ${segment(id)}`;
    const project = record(data.projects, "Project", id);
    const openRoles = data.projectRoles.filter((r) => r.projectId === id).map((r) => `${word("role", r.role)} x ${r.count}`);
    return [
      `project "${project.title}", of type ${word("projectType", project.type)}`,
      `  description: ${project.description ?? "none"}`,
      `  open roles: ${listed(openRoles)}`,
    ].join("\n");
  };

  const brings = opportunity.audienceExpansion
    .filter((item) => item.segmentIds.length > 0)
    .map((item) => `- ${talentName(item.talentId)} brings: ${listed(item.segmentIds.map(segment))}`);

  return [
    `Language to write in: ${language === "ro" ? "Romanian" : "English"}`,
    `Today: ${today}`,
    `Result type: ${groups ? "groups (the members would work together)" : "people (one person for the Anchor)"}`,
    `Goal of the search: ${word("goal", query.goal)}`,
    `Planned project type: ${word("projectType", query.projectType) ?? "not given"}`,
    `Anchor: ${anchor()}`,
    `Members:\n${members.join("\n")}`,
    `Fits roles: ${listed(opportunity.fitsRoles.map((role) => word("role", role)))}`,
    `Reasons:\n${opportunity.reasons.map(reasonLine).join("\n")}`,
    `New audience:\n${brings.join("\n") || "none"}`,
    `Risks:\n${opportunity.risks.map(riskLine).join("\n") || "none"}`,
  ].join("\n\n");
}
