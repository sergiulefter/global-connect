import type { ActiveData } from "../../shared/activeData";
import { isCompilation } from "../../shared/appearance";
import type { Condition, HistoryFilter } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";
import { podcastRoots } from "./interpretConditions";
import { namedTalents } from "./interpretNames";
import { seriesIn, words } from "./interpretSeries";

function hostedBy(id: string, data: ActiveData) {
  const roots = new Set(podcastRoots(data));
  const projects = new Map(data.projects.map(p => [p.id, p]));
  const shows = new Set<string>();
  for (const credit of data.projectTalents) {
    if (credit.talentId !== id || !["host", "co_host"].includes(credit.role)) continue;
    let project = projects.get(credit.projectId);
    if (project?.type !== "episode" || isCompilation(project)) continue;
    while (project && !roots.has(project.id)) project = project.parentId ? projects.get(project.parentId) : undefined;
    if (project) shows.add(project.id);
  }
  return [...shows].sort();
}

type Episode = { history: HistoryFilter };
type Subject = Episode | { or: Episode[] };

function subject(name: string, data: ActiveData): Subject | "clarify" | undefined {
  const title = words(name).replace(/\band\b/g, "si");
  const shows = seriesIn(title, data).filter(s => s.alias === title);
  if (shows.length === 1) {
    return { history: { projectId: shows[0].id, scope: "descendants", types: ["episode"], roles: ["guest"] } };
  }
  const host = name.replace(/^podcast(?:ul|urile) lui /, "").replace(/'s(?: (?:podcasts?|shows?))?$/, "");
  const talents = namedTalents(host, data);
  if (!talents.length) return;
  if (talents.length !== 1) return "clarify";
  const withTalentId = talents[0].id;
  // A regular host may be absent from an episode or appear as a guest.
  // Keep the host test on each episode even after identifying the shows.
  const or = hostedBy(withTalentId, data).map((projectId): Episode => ({
    history: { projectId, scope: "tree", types: ["episode"], roles: ["guest"], withTalentId, withRoles: ["host", "co_host"] },
  }));
  return or.length > 1 ? { or } : or[0] ?? "clarify";
}

// Two hosts can share a show. Keep that show as one kind of experience
// so a single episode with both hosts can satisfy both guest tests.
function both(first: Subject, second: Subject): Condition {
  const left = "or" in first ? first.or : [first];
  const right = "or" in second ? second.or : [second];
  if (!left.some(a => right.some(b => a.history.projectId === b.history.projectId))) return { and: [first, second] };
  const choices = left.flatMap(a => right.map((b): Condition => {
    if (a.history.projectId === b.history.projectId) {
      if (!a.history.withTalentId) return b;
      if (!b.history.withTalentId) return a;
    }
    return { and: [a, b] };
  }));
  return choices.length === 1 ? choices[0] : { or: choices };
}

// Try whole titles before splitting, since a conjunction can be part of a title.
function subjects(names: string, data: ActiveData) {
  const single = subject(names, data);
  if (single) return single;
  for (const split of names.matchAll(/,? (?:cat )?(si|and|sau|or) (?:la |on )?/g)) {
    const first = subject(names.slice(0, split.index), data);
    if (!first) continue;
    const second = subject(names.slice(split.index + split[0].length), data);
    if (!second) continue;
    if (first === "clarify" || second === "clarify") return "clarify";
    return ["or", "sau"].includes(split[1]) ? { or: [first, second] } : both(first, second);
  }
}

// Replace only a complete guest lookup. A known Talent without documented
// podcast hosting cannot support a positive test or an exclusion.
export function podcastGuests(text: string, fields: QueryInput, data: ActiveData) {
  if (fields.intent !== "facts" || !fields.condition || fields.unverified?.length) return;
  const prefix = /^(?:cine a fost invitat (?:atat la|si la|la|in ambele podcasturi,?)|ce invitati au avut in comun|who (?:was|has been) a guest on(?: both)?|which guests (?:have )?appeared on(?: both)?) (.+)$/;
  const names = prefix.exec(text.replace(/[?.!]+$/, ""))?.[1];
  if (!names) return;
  const [positive, negative, more] = names.split(/,? (?:dar nu la|but not on) /);
  if (more) return;
  const condition = subjects(positive, data);
  const excluded = negative && subject(negative, data);
  if (!condition || (negative && !excluded)) return;
  if (condition === "clarify" || excluded === "clarify") return "clarify";
  fields.condition = excluded ? { and: [condition, { not: excluded }] } : condition;
  if (fields.roles?.length === 1 && fields.roles[0] === "guest") fields.roles = [];
}
