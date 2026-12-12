import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import type { ConnectionPath, Reason, Risk } from "../../shared/opportunity";
import type { PitchWords } from "./pitchWords";

// The Reasons and Risks of one Opportunity as lines the model can build an
// idea on (docs/01-architecture/ai.md, Job 3): names where the card has
// counts, and no points. A model that reads "10 of 10 points" writes about
// the score; one that reads "genres in common: Comedie" writes about people.

/** The Genres or Audience Segments of the Anchor, as step 1 of engine.md gives them to the Target. */
function anchorIds(body: PitchBody, data: ActiveData, kind: "genre" | "segment"): string[] {
  const { anchorType: type, anchorId: id } = body.query;
  if (kind === "genre") {
    if (type === "talent") return data.talentGenres.filter((l) => l.talentId === id).map((l) => l.genreId);
    if (type === "project") return data.projectGenres.filter((l) => l.projectId === id).map((l) => l.genreId);
    return type === "genre" && id !== null ? [id] : [];
  }
  if (type === "talent") return data.talentAudiences.filter((l) => l.talentId === id).map((l) => l.segmentId);
  if (type === "project") return data.projectAudiences.filter((l) => l.projectId === id).map((l) => l.segmentId);
  if (type === "brand") return data.brandAudiences.filter((l) => l.brandId === id).map((l) => l.segmentId);
  return type === "segment" && id !== null ? [id] : [];
}

/**
 * What both sides have: with `people` the member and the Anchor, with
 * `groups` all the members. The same sets the Engine counted for the card.
 */
function inCommon(body: PitchBody, data: ActiveData, kind: "genre" | "segment"): string[] {
  const of = (talentId: string) =>
    kind === "genre"
      ? data.talentGenres.filter((l) => l.talentId === talentId).map((l) => l.genreId)
      : data.talentAudiences.filter((l) => l.talentId === talentId).map((l) => l.segmentId);
  const sides = body.opportunity.members.map((member) => of(member.id));
  if (body.query.resultType !== "groups") sides.push(anchorIds(body, data, kind));
  return sides[0].filter((id) => sides.every((side) => side.includes(id)));
}

/** A Connection Path in words: who links whom, and on which Projects. */
function pathLine(path: ConnectionPath, w: PitchWords): string {
  const from = w.talent(path.fromId).name;
  const to = w.talent(path.toId).name;
  if (path.distance === 1) return `${from} and ${to} have worked together, most recently on ${w.title(path.projectIds[0])}`;
  if (path.distance === 2 && path.viaTalentId !== null) {
    const via = w.talent(path.viaTalentId).name;
    return `${from} and ${to} have not worked together; ${via} has worked with both: with ${from} on ${w.title(path.projectIds[0])}, with ${to} on ${w.title(path.projectIds[1])}`;
  }
  return `${from} and ${to} have no link through shared projects`;
}

function reasonLine(reason: Reason, body: PitchBody, data: ActiveData, w: PitchWords): string {
  const groups = body.query.resultType === "groups";
  const between = groups ? "shared by all members" : "in common with the Anchor";
  switch (reason.component) {
    case "audience": {
      const unknown = body.opportunity.members.filter((m) => !data.talentAudiences.some((l) => l.talentId === m.id));
      if (unknown.length > 0) return `audience: the audience segments of ${w.listed(unknown.map((m) => w.talent(m.id).name))} are not known`;
      const common = inCommon(body, data, "segment").map(w.segment);
      return common.length > 0 ? `audience: audience segments ${between}: ${common.join(", ")}` : `audience: no audience segment ${between}`;
    }
    case "connection":
      return `connection: ${body.opportunity.connectionPaths.map((path) => pathLine(path, w)).join("; ")}`;
    case "skills":
      return `skills: has: ${w.listed(reason.params.matchedSkillIds.map(w.skill))}; missing: ${w.listed(reason.params.missingSkillIds.map(w.skill))}`;
    case "roles":
      return `roles: can be: ${w.listed(reason.params.matchedRoles.map((role) => w.word("role", role)))}`;
    case "genre": {
      const common = inCommon(body, data, "genre").map(w.genre);
      return common.length > 0 ? `genre: genres ${between}: ${common.join(", ")}` : `genre: no genre ${between}`;
    }
    case "experience": {
      const type = w.word("projectType", reason.params.projectType);
      if (groups) return `experience: ${reason.params.withExperience} of ${reason.params.total} have done a project of type ${type}`;
      return `experience: ${reason.params.withExperience > 0 ? "has done" : "has not done"} a project of type ${type}`;
    }
    case "platform": {
      const common = reason.params.sharedPlatforms.map((platform) => w.word("platform", platform));
      return common.length > 0 ? `platform: platforms ${between}: ${w.listed(common)}` : `platform: no platform ${between}`;
    }
    case "home":
      if (groups) return `home: ${reason.params.internalCount} of ${reason.params.total} signed to the group`;
      return `home: ${reason.params.internalCount > 0 ? "signed to the group" : "external"}`;
  }
}

/**
 * The Reasons that apply, in two lists, each strongest first: those with at
 * least half of their points, and the rest. A Reason that does not apply to
 * the question is left out: it says nothing about these people.
 */
export function reasonLines(body: PitchBody, data: ActiveData, w: PitchWords): { strong: string[]; weak: string[] } {
  const applicable = body.opportunity.reasons.filter((reason) => reason.applicable).sort((a, b) => b.points - a.points);
  const lines = (reasons: Reason[]) => reasons.map((reason) => `- ${reasonLine(reason, body, data, w)}`);
  return {
    strong: lines(applicable.filter((reason) => 2 * reason.points >= reason.maxPoints)),
    weak: lines(applicable.filter((reason) => 2 * reason.points < reason.maxPoints)),
  };
}

/** `over_budget` without its amounts: the model knows the Risk is there, and has no Fee or Budget to repeat. */
export function riskLine(risk: Risk, data: ActiveData, w: PitchWords): string {
  const names = (ids: string[]) => w.listed(ids.map((id) => w.talent(id).name));
  switch (risk.code) {
    case "over_budget":
      return "- over budget (the card shows it; never mention it or anything about money)";
    case "brand_category_conflict": {
      const brands = risk.params.brandIds.map((id) => w.record(data.brands, "Brand", id).name);
      return `- brand conflict in the category ${w.category(risk.params.categoryId)}: ${names(risk.params.talentIds)} with ${w.listed(brands)}`;
    }
    case "reach_gap":
      return `- very different audience sizes: ${names(risk.params.talentIds)}`;
    case "recent_collaboration":
      return `- worked together within the last year: ${names(risk.params.talentIds)} on ${w.title(risk.params.projectId)}`;
  }
}
