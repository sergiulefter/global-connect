import type { ActiveData } from "../shared/activeData";
import type { EngineResult } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { selectCandidates } from "./candidates";
import { groupOpportunities } from "./groups";
import { indexData } from "./indexData";
import { rank } from "./order";
import { peopleOpportunities } from "./people";
import { projectGroupOpportunities } from "./projectGroups";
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
  const index = indexData(data);
  const target = buildTarget(query, index);
  const candidates = selectCandidates(query, target, index, today);

  if (candidates.anchorUnavailable) {
    return { opportunities: [], hidden: candidates.hidden, warnings: ["anchor_unavailable"] };
  }

  // Groups are ranked and cut before the explanation data is built: see groups.ts.
  const opportunities =
    query.resultType === "groups"
      ? query.anchorType === "project"
        ? projectGroupOpportunities(candidates.ids, target, query, index, today)
        : groupOpportunities(candidates.ids, target, query, index, today)
      : rank(
          peopleOpportunities(candidates.ids, target, query, index, today),
          query.limit,
          (opportunity) => opportunity.members[0].reach ?? 0,
        );
  return { opportunities, hidden: candidates.hidden, warnings: [] };
}
