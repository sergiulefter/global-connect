import { experienceTests, realitySkill, type Condition } from "../shared/condition";
import type { Query } from "../shared/query";
import competitionSources from "./adventureReality.json";
import { creditCount, credits, seriesOf } from "./historyCredits";
import type { DataIndex } from "./indexData";

// A list Skill and the same Skill in a condition must give identical results.
export function experienceCondition({ condition, skillIds }: Query): Condition | null {
  if (!condition || !skillIds.includes(realitySkill)) return condition;
  if (experienceTests(condition).some(test => test.length === 1 && "field" in test[0])) return condition;
  const group = "and" in condition ? condition : { and: [condition] };
  return { ...group, and: [...group.and, { field: "skillIds", value: realitySkill }] };
}

function competitions(id: string, index: DataIndex) {
  if (!index.skillsOf(id).has(realitySkill)) return [];
  return [...index.projectsOf(id)].filter(key => {
    const p = index.project(key);
    return p.type === "video_series" && index.creditRole(key, id) === "lead" &&
      p.source.split(";").some(source => competitionSources.includes(source.trim()));
  });
}

// Augmenting paths let a more specific criterion displace a broad one.
// Greedy selection would depend on the order of the credits or filters.
function distinct(options: ReadonlySet<string>[]) {
  const assigned = new Map<string, number>();
  function assign(slot: number, visited: Set<string>): boolean {
    for (const key of options[slot]) {
      if (visited.has(key)) continue;
      visited.add(key);
      const prior = assigned.get(key);
      if (prior === undefined || assign(prior, visited)) {
        assigned.set(key, slot);
        return true;
      }
    }
    return false;
  }
  return options.every((_, slot) => assign(slot, new Set()));
}

type Group = Extract<Condition, { and: Condition[] }>;
type Proof = { competitions: string[]; common?: Set<string> };

export function experienceProof(id: string, group: Group, index: DataIndex): Proof | false | undefined {
  const tests = experienceTests(group);
  if (tests.length < 2) return;
  const races = tests.some(test => test.some(c => "field" in c)) ? competitions(id, index) : [];
  const series = tests.some(test => test.some(c => "field" in c || c.history.types?.includes("video_series")));
  const choices = tests.map(test => {
    const keys = new Set<string>();
    const kinds = test.map(c => {
      if ("field" in c) {
        races.forEach(key => keys.add(key));
        return realitySkill;
      }
      const h = c.history;
      const found = credits(id, h, index);
      const n = creditCount(found, h, index, id);
      if (n >= (h.min ?? 1) && (h.max === undefined || n <= h.max)) {
        found.forEach(key => keys.add(key));
      }
      return JSON.stringify([h.projectId, h.types?.slice().sort(), h.roles?.slice().sort()]);
    });
    // An episode count is checked on actual episodes. Do not turn two
    // episodes on one show into a requirement for two different shows.
    const single = test.length === 1 && "history" in test[0] ? test[0].history : undefined;
    const minimum = single?.countBy || (series && !single?.types?.includes("video_series")) ? 1 : single?.min ?? 1;
    return { kind: kinds.sort().join("|"), keys, minimum };
  });
  if (group.sameProject) {
    const common = new Set([...choices[0].keys].filter(key => choices.every(c => c.keys.has(key))));
    return common.size ? { competitions: races, common } : false;
  }
  // Repeated windows on one kind of experience are independent filters.
  // Never pick the first window as the only possible witness.
  const kinds = new Map<string, { projects: Set<string>; minimum: number }>();
  for (const { kind, keys, minimum } of choices) {
    const entry = kinds.get(kind) ?? { projects: new Set<string>(), minimum };
    for (const key of keys) entry.projects.add(series ? seriesOf(key, index) ?? key : key);
    entry.minimum = Math.max(entry.minimum, minimum);
    kinds.set(kind, entry);
  }
  const slots: Set<string>[] = [];
  for (const { projects, minimum } of kinds.values()) {
    if (projects.size < minimum) return false;
    for (let i = 0; i < minimum; i++) slots.push(projects);
  }
  return distinct(slots) ? { competitions: races } : false;
}
