import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { talentMentions, talentNames } from "./interpretNames";
import { interpretSystemMessage } from "./interpretPrompt";
import { population } from "./trioProfile";

const date = "2026-12-21";

/** Measure the actual system text and deterministic name checks, without
 * running a model on fabricated records or changing the Mac's saved prompts. */
export async function identityProfile(n: number) {
  const data = loadDataset("data/seed");
  const baseline = interpretSystemMessage(data, date);
  const added = n - data.talents.length;
  if (added < 1) throw Error("Need at least one new profile");
  const fixture = population(added);
  for (const t of fixture.talents) data.talents.push({ ...t, divisionId: data.divisions[0].id });
  const expanded = interpretSystemMessage(data, date);
  const missing: string[] = [], ambiguous: string[] = [];
  let checked = 0;
  for (const { id, name } of data.talents) {
    for (const alias of new Set([name, ...talentNames(name)])) {
      const mentions = talentMentions("Ce legătură are " + alias + "?", data);
      checked++;
      if (!mentions.ids.has(id)) missing.push(alias);
      if (mentions.ambiguous || mentions.ids.size > 1) ambiguous.push(alias);
    }
  }

  // Force a real alias collision, then name the requested Talent precisely.
  data.talents.at(-1)!.name = "Artist Beta (SICKOTOY)";
  const ask = (name: string) => interpret("Who connects " + name + " and INNA?", data, date,
    fakeModel({ projectFacts: { talentId: "tal_sickotoy", withTalentId: "tal_inna", kind: "relationship" } }).callModel);
  const first = await ask("SICKOTOY");
  const clarified = await ask("Alex Cotoi");
  return { checked, missing, ambiguous, collisionPaused: !!first.query.unverified.length,
    recovered: !clarified.query.unverified.length && clarified.query.projectFacts?.talentId === "tal_sickotoy",
    originalBytes: Buffer.byteLength(baseline), expandedBytes: Buffer.byteLength(expanded) };
}

export function sparseProfile(n: number) {
  const data = population(n);
  const query = fillQueryDefaults({ projectType: "song" });
  const start = performance.now();
  const people = runEngine(query, data, date);
  const peopleMs = performance.now() - start;
  const pairStart = performance.now();
  const pairs = runEngine({ ...query, resultType: "groups" }, data, date);
  const pairsMs = performance.now() - pairStart;
  const noHistory = runEngine(fillQueryDefaults({ intent: "facts", condition: { history: { max: 0 } } }), data, date);
  return { n, peopleMs, pairsMs, people: people.opportunities.length,
    pairs: pairs.opportunities.length, noHistory: noHistory.facts!.length };
}
