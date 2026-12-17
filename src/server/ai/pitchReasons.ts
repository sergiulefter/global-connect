import { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import type { ConnectionPath, Reason, Risk } from "../../shared/opportunity";
import { isPlanned, type PitchWords } from "./pitchWords";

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

/** A group proposed for a Project Anchor: each member is compared with the Project (engine.md, step 4). */
export const isGroupForProject = (body: PitchBody): boolean =>
  body.query.resultType === "groups" && body.query.anchorType === "project";

/**
 * What both sides have: with `people` the member and the Anchor, with
 * `groups` all the members, and for a group with a Project Anchor what the
 * Project has in common with at least one member. The same sets the Engine
 * counted for the card.
 */
function inCommon(body: PitchBody, data: ActiveData, kind: "genre" | "segment"): string[] {
  const of = (talentId: string) =>
    kind === "genre"
      ? data.talentGenres.filter((l) => l.talentId === talentId).map((l) => l.genreId)
      : data.talentAudiences.filter((l) => l.talentId === talentId).map((l) => l.segmentId);
  const sides = body.opportunity.members.map((member) => of(member.id));
  if (isGroupForProject(body)) return anchorIds(body, data, kind).filter((id) => sides.some((side) => side.includes(id)));
  if (body.query.resultType !== "groups") sides.push(anchorIds(body, data, kind));
  return sides[0].filter((id) => sides.every((side) => side.includes(id)));
}

type Told = { data: ActiveData; w: PitchWords; today: string };

/**
 * What two Talents of a path share, as the Pitch may say it. Check the date again
 * before describing a path as completed work.
 */
function sharedWork(a: string, b: string, projectId: string, { data, w, today }: Told): { done: string | null; planned: string | null } {
  if (!isPlanned(w.record(data.projects, "Project", projectId), today)) return { done: w.title(projectId), planned: null };
  const history = projectHistory(data.projects, today);
  const on = (talentId: string) => new Set(data.projectTalents.filter((l) =>
    l.talentId === talentId && history.directCredit(l)).map((l) => l.projectId));
  const [mine, theirs] = [on(a), on(b)];
  const [done] = data.projects
    .filter((p) => mine.has(p.id) && theirs.has(p.id))
    .sort((x, y) => (x.startDate < y.startDate ? 1 : x.startDate > y.startDate ? -1 : x.id < y.id ? -1 : 1));
  return { done: done === undefined ? null : w.title(done.id), planned: w.title(projectId) };
}

/** A Connection Path in words: who links whom, and on which Projects. */
function pathLine(path: ConnectionPath, told: Told): string {
  const { w } = told;
  const from = w.talent(path.fromId).name;
  const to = w.talent(path.toId).name;
  if (path.distance === 1) {
    const { done, planned } = sharedWork(path.fromId, path.toId, path.projectIds[0], told);
    const ahead = planned === null ? "" : `both are on the planned project ${planned}, which has not happened yet`;
    if (done === null) return `${from} and ${to} have no documented direct work together; ${ahead}`;
    return `${from} and ${to} have worked together, most recently on ${done}${ahead && `; ${ahead}`}`;
  }
  if (path.distance === 2 && path.viaTalentId !== null) {
    const via = w.talent(path.viaTalentId).name;
    const withFrom = sharedWork(path.viaTalentId, path.fromId, path.projectIds[0], told);
    const withTo = sharedWork(path.viaTalentId, path.toId, path.projectIds[1], told);
    if (withFrom.planned === null && withTo.planned === null) {
      return `${from} and ${to} have no documented direct work together; ${via} has worked with both: with ${from} on ${withFrom.done}, with ${to} on ${withTo.done}`;
    }
    // Work done first, then the planned Project of the path: neither is left out.
    const side = (name: string, work: typeof withFrom) =>
      [
        work.done === null ? null : `has worked with ${name} on ${work.done}`,
        work.planned === null ? null : `is on the planned project ${work.planned} with ${name}, which has not happened yet`,
      ]
        .filter((part) => part !== null)
        .join(" and ");
    return `${from} and ${to} have no documented direct work together; ${via} links them: ${via} ${side(from, withFrom)}; ${via} ${side(to, withTo)}`;
  }
  return `${from} and ${to} have no documented link through shared projects`;
}

/**
 * The `experience` rule of engine.md, step 4, over work done only: a Project
 * of the type, or a child of one, that is not planned and is not the Anchor
 * Project or a child of it.
 */
function hasDone(talentId: string, projectType: string, anchorProjectId: string | null, { data, today }: Told): boolean {
  const history = projectHistory(data.projects, today);
  const byId = new Map(data.projects.map((p) => [p.id, p]));
  return data.projectTalents.some((l) => {
    const project = byId.get(l.projectId);
    if (l.talentId !== talentId || project === undefined || history.compilation(project.id) || isPlanned(project, today)) return false;
    if (anchorProjectId !== null && (project.id === anchorProjectId || history.ancestors(project.id).has(anchorProjectId))) return false;
    return project.type === projectType || [...history.ancestors(project.id)].some((id) => history.realized(id) && byId.get(id)?.type === projectType);
  });
}

function reasonLine(reason: Reason, body: PitchBody, told: Told): string {
  const { data, w } = told;
  const groups = body.query.resultType === "groups";
  const forProject = isGroupForProject(body);
  const between = forProject
    ? "that the Anchor shares with at least one member"
    : groups
      ? "shared by all members"
      : "in common with the Anchor";
  switch (reason.component) {
    case "audience": {
      const { members } = body.opportunity;
      const unknown = members.filter((m) => !data.talentAudiences.some((l) => l.talentId === m.id));
      const notKnown = unknown.length > 0 ? `the audience segments of ${w.listed(unknown.map((m) => w.talent(m.id).name))} are not known` : null;
      // With one member unknown there is still an overlap to tell only for a group
      // with a Project Anchor: what the Project shares with the other members.
      if (notKnown !== null && !(forProject && unknown.length < members.length)) return `audience: ${notKnown}`;
      const common = inCommon(body, data, "segment").map(w.segment);
      const overlap = common.length > 0 ? `audience segments ${between}: ${common.join(", ")}` : `no audience segment ${between}`;
      return `audience: ${overlap}${notKnown === null ? "" : `; ${notKnown}`}`;
    }
    case "connection":
      return `connection: ${body.opportunity.connectionPaths.map((path) => pathLine(path, told)).join("; ")}`;
    case "skills": {
      const has = w.listed(reason.params.matchedSkillIds.map(w.skill));
      const missing = w.listed(reason.params.missingSkillIds.map(w.skill));
      // The lists of the card: a Skill is there when one member has it, and missing when none does.
      if (forProject) return `skills: at least one member has: ${has}; no member has: ${missing}`;
      return `skills: has: ${has}; missing: ${missing}`;
    }
    case "roles":
      return `roles: ${forProject ? "at least one member can be" : "can be"}: ${w.listed(reason.params.matchedRoles.map((role) => w.word("role", role)))}`;
    case "genre": {
      const common = inCommon(body, data, "genre").map(w.genre);
      return common.length > 0 ? `genre: genres ${between}: ${common.join(", ")}` : `genre: no genre ${between}`;
    }
    case "experience": {
      const { projectType, withExperience, total } = reason.params;
      const type = w.word("projectType", projectType);
      // Recheck the evidence as of the Pitch date.
      const anchorProjectId = body.query.anchorType === "project" ? body.query.anchorId : null;
      const done = projectType === null ? 0 : body.opportunity.members.filter((m) => hasDone(m.id, projectType, anchorProjectId, told)).length;
      const ahead = Math.max(0, withExperience - done);
      const planned = "a planned one, which has not happened yet";
      if (groups) return `experience: ${done} of ${total} have done a project of type ${type}${ahead > 0 ? `; ${ahead} more of them only have ${planned}` : ""}`;
      if (done > 0) return `experience: has done a project of type ${type}`;
      return `experience: has not done a project of type ${type}${ahead > 0 ? ` yet; is on ${planned}` : ""}`;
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
export function reasonLines(body: PitchBody, data: ActiveData, w: PitchWords, today: string): { strong: string[]; weak: string[] } {
  const applicable = body.opportunity.reasons.filter((reason) => reason.applicable).sort((a, b) => b.points - a.points);
  const lines = (reasons: Reason[]) => reasons.map((reason) => `- ${reasonLine(reason, body, { data, w, today })}`);
  return {
    strong: lines(applicable.filter((reason) => 2 * reason.points >= reason.maxPoints)),
    weak: lines(applicable.filter((reason) => 2 * reason.points < reason.maxPoints)),
  };
}

/** `over_budget` without its amounts: the model knows the Risk is there, and has no Fee or Budget to repeat. */
export function riskLine(risk: Risk, data: ActiveData, w: PitchWords, today: string): string {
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
    case "recent_collaboration": {
      const { talentIds, projectId } = risk.params;
      // Never describe a planned credit as completed work.
      if (isPlanned(w.record(data.projects, "Project", projectId), today)) {
        return `- already both on the planned project ${w.title(projectId)}, which has not happened yet: ${names(talentIds)}`;
      }
      return `- worked together within the last year: ${names(talentIds)} on ${w.title(projectId)}`;
    }
  }
}
