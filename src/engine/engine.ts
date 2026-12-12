import type { ActiveData } from "../shared/activeData";
import type { EngineResult, Opportunity } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { selectCandidates } from "./candidates";
import { indexData } from "./indexData";
import { peopleOpportunities } from "./people";
import { buildTarget } from "./target";

// The Engine of docs/01-architecture/engine.md. Pure: the same Query, Active
// Data and date always give the same answer. No AI, no network, no database
// and no clock: `today` is an argument.

/** Step 6: score descending, then id ascending. */
const byScoreThenId = (a: Opportunity, b: Opportunity): number =>
  b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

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
  if (query.resultType === "groups") {
    throw new Error("Result Type groups is not built yet (Engine 2 of the build plan)");
  }

  const opportunities = peopleOpportunities(candidates.ids, target, query, index, today)
    .sort(byScoreThenId)
    .slice(0, query.limit);
  return { opportunities, hidden: candidates.hidden, warnings: [] };
}
