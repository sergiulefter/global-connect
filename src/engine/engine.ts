import { projectCapacity } from "./capacity";
import { explainPositions } from "./positions";
import { queryConditions } from "../shared/condition";
import type { ActiveData } from "../shared/activeData";
import type { EngineResult } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { evidenceFor, missingCampaignHistory } from "./conditions";
import { selectCandidates } from "./candidates";
import { automaticIdea, groupIdea } from "./ideas";
import { groupOpportunities } from "./groups";
import { indexData } from "./indexData";
import { rank } from "./order";
import { peopleOpportunities } from "./people";
import { projectGroupOpportunities } from "./projectGroups";
import { projectsForTalent } from "./projects";
import { projectFacts } from "./projectFacts";
import { buildTarget } from "./target";

// The Engine of docs/01-architecture/engine.md. Pure: the same Query, Active
// Data and date always give the same answer. No AI, no network, no database
// and no clock: `today` is an argument.

/**
 * @param query A complete, valid Query: `parseQuery` and `findUnknownQueryIds` come first.
 * @param data All Active Data.
 * @param today The date of the run, `YYYY-MM-DD`.
 */
export function runEngine(query: Query, data: ActiveData, today: string): EngineResult {
  if (query.unverified.length) {
    return { opportunities: [], hidden: { unavailable: 0, exclusivity: 0, restriction: 0 }, warnings: [] };
  }
  const index = indexData(data, today);
  if (queryConditions(query).some((c) => missingCampaignHistory(c, index))) {
    return { opportunities: [], hidden: { unavailable: 0, exclusivity: 0, restriction: 0 }, warnings: ["campaign_history_unavailable"] };
  }
  if (query.projectFacts) {
    return { opportunities: [], projectFacts: projectFacts(query.projectFacts, index), hidden: { unavailable: 0, exclusivity: 0, restriction: 0 }, warnings: [] };
  }
  if (query.resultType === "projects") return projectsForTalent(query, data.projects, index, today);
  if (query.resultType === "ideas") {
    const fixed = query.additionalTalentIds.length ? [query.anchorId!, ...query.additionalTalentIds].sort() : undefined;
    const { type: projectType, formats } = query.projectType
      ? { type: query.projectType, formats: undefined }
      : fixed ? groupIdea(fixed, index, query.nonMusic) : automaticIdea(query.anchorId!, index);
    const group: Query = { ...query, resultType: "groups", projectType,
      ...(fixed && { anchorType: null, anchorId: null, additionalTalentIds: [], nonMusic: undefined, ideaConstraints: undefined }) };
    const target = buildTarget(group, index);
    const candidates = selectCandidates(group, target, index, today, fixed);
    if (candidates.anchorUnavailable || (fixed && candidates.hidden.unavailable)) return { opportunities: [], hidden: candidates.hidden, warnings: ["anchor_unavailable"] };
    const opportunities = groupOpportunities(candidates.ids, target, group, index, today)
      .map((o) => ({ ...o, ideaType: projectType }));
    return { opportunities, hidden: candidates.hidden, warnings: [],
      ...(formats && { ideaFormats: formats }),
      ...(!opportunities.length && explainPositions(candidates.ids, query, index)) };
  }
  const target = buildTarget(query, index);
  const candidates = selectCandidates(query, target, index, today);

  if (query.intent === "facts") {
    const facts = candidates.ids
      .map((id) => evidenceFor(id, query, index))
      .sort((a, b) => {
        if (b.credits.length !== a.credits.length) return b.credits.length - a.credits.length;
        const dateA = a.credits[0]?.startDate ?? "";
        const dateB = b.credits[0]?.startDate ?? "";
        if (dateB !== dateA) return dateB.localeCompare(dateA);
        const nameDiff = index.talent(a.talentId).name.localeCompare(index.talent(b.talentId).name, "ro");
        if (nameDiff !== 0) return nameDiff;
        return a.talentId.localeCompare(b.talentId);
      });
    return { opportunities: [], facts, warnings: [], hidden: candidates.hidden };
  }
  if (candidates.anchorUnavailable) {
    return { opportunities: [], hidden: candidates.hidden, warnings: ["anchor_unavailable"] };
  }

  const capacity = query.anchorType === "project" ? projectCapacity(query, index) : undefined;
  // Groups are ranked and cut before the explanation data is built: see groups.ts.
  const opportunities =
    query.resultType === "groups"
      ? capacity
        ? projectGroupOpportunities(candidates.ids, target, query, index, today, capacity.assign)
        : groupOpportunities(candidates.ids, target, query, index, today)
      : rank(
          peopleOpportunities(candidates.ids, target, query, index, today, capacity?.assign),
          query.limit,
          (opportunity) => opportunity.members[0].reach ?? 0,
        );
  return { opportunities, hidden: candidates.hidden, warnings: [],
    ...(capacity && { capacity: capacity.report }),
    ...(!opportunities.length && !capacity?.report.blocked && explainPositions(candidates.ids, query, index)) };
}
