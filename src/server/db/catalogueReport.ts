import { isDeepStrictEqual } from "node:util";
import cases from "../../engine/catalogue.cases.json";
import { runEngine } from "../../engine/engine";
import { projectHistory } from "../../engine/history";
import { ACTIVE_DATA_TABLES, type ActiveData } from "../../shared/activeData";
import { fillQueryDefaults, findUnknownQueryIds, parseQuery } from "../../shared/query";
import { pitchFacts } from "../ai/pitchFacts";

// Exact duplicate keys are rejected by loadDataset. These are editorial
// questions only. Never merge names or infer a skill from a credit here.
function repeated(keys: [string, string][]) {
  const groups = new Map<string, string[]>();
  for (const [key, id] of keys) {
    if (key) groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups.values()].filter((ids) => ids.length > 1);
}

const normalize = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const music = (type: string) => type === "song" || type === "music_video";

export function reviewCredits(data: ActiveData, date: string) {
  const history = projectHistory(data.projects, date);
  const projects = new Map(data.projects.map((p) => [p.id, p]));
  const credited = new Set(data.projectTalents.map((r) => r.projectId));
  const featured = new Set<string>();
  for (const { talentId, projectId, role } of data.projectTalents) {
    if (!history.realized(projectId)) continue;
    const type = projects.get(projectId)!.type;
    if (music(type) && role === "featured") {
      featured.add(talentId);
    }
  }
  const skill = "skl_music_feature_credit";
  const tagged = new Set(data.talentSkills.filter((s) => s.skillId === skill).map((s) => s.talentId));
  return {
    similarTalents: repeated(data.talents.map((t) => [normalize(t.name), t.id])),
    similarProjects: repeated(data.projects.map((p) => [normalize(p.title), p.id])),
    repeatedSources: repeated(data.projects.map((p) => [/^https?:\/\/\S+$/.test(p.source) ? p.source : "", p.id])),
    missingCredits: data.projects.filter((p) => history.realized(p.id) && !credited.has(p.id)).map((p) => p.id),
    featuredWithoutSkill: [...featured].filter((id) => !tagged.has(id)).sort(),
    skillWithoutFeatured: [...tagged].filter((id) => !featured.has(id)).sort(),
  };
}

function snapshot(data: ActiveData, date: string) {
  const facts = cases.map(({ query }) => {
    const input = parseQuery(query);
    if (!input.success) throw Error(input.issues.join(", "));
    if (findUnknownQueryIds(input.query, data).length) return null;
    return runEngine(input.query, data, date).facts?.map((row) => row.talentId).sort() ?? null;
  });
  const rankings = new Map(data.talents.map(({ id }) => {
    const query = fillQueryDefaults({ anchorType: "talent", anchorId: id });
    return [id, runEngine(query, data, date).opportunities.map((o) => o.id)];
  }));
  const shown: string[] = [], omitted: string[] = [];
  const pairs = new Map<string, string[]>();
  for (const p of data.projects) {
    if (!music(p.type) || p.status !== "finished" || p.startDate > date) continue;
    const ids = data.projectTalents.filter((c) => c.projectId === p.id && ["lead", "featured"].includes(c.role)).map((c) => c.talentId);
    for (const a of ids) for (const b of ids) if (a < b) {
      const key = JSON.stringify([a, b]);
      pairs.set(key, [...(pairs.get(key) ?? []), p.id]);
    }
  }
  for (const [key, projects] of pairs) {
    const [anchorId, value] = JSON.parse(key);
    const query = fillQueryDefaults({ anchorType: "talent", anchorId, projectType: "song", resultType: "ideas",
      condition: { field: "talentId", value } });
    const [opportunity] = runEngine(query, data, date).opportunities;
    const input = opportunity ? pitchFacts({ query: { ...query, resultType: "groups" }, opportunity, language: "ro", dataVersion: 1 }, data, date) : "";
    for (const id of projects) {
      const title = data.projects.find((p) => p.id === id)!.title;
      (input.includes(`"${title}"`) ? shown : omitted).push(`${anchorId} + ${value} / ${id}`);
    }
  }
  return { facts, rankings, shown, omitted };
}

export function catalogueReport(before: ActiveData, after: ActiveData, date: string) {
  const a = snapshot(before, date), b = snapshot(after, date);
  const changes = [...a.rankings].flatMap(([id, old]) => {
    const next = b.rankings.get(id) ?? [];
    return isDeepStrictEqual(old, next) ? [] : [{ id, before: old, after: next }];
  });
  return {
    date,
    tables: Object.fromEntries(ACTIVE_DATA_TABLES.map((k) => [k, [before[k].length, after[k].length]])),
    review: reviewCredits(after, date),
    factsChecked: cases.length,
    changedFacts: cases.flatMap(({ number, prompt }, i) => isDeepStrictEqual(a.facts[i], b.facts[i]) ? [] :
      [{ number, prompt, before: a.facts[i], after: b.facts[i] }]),
    rankingsChecked: a.rankings.size,
    topTenChanges: changes.length,
    membershipChanges: changes.filter((r) => !isDeepStrictEqual([...r.before].sort(), [...r.after].sort())).length,
    newLeaders: changes.filter((r) => r.before[0] !== r.after[0]).map((r) => ({ id: r.id, before: r.before[0], after: r.after[0] })),
    changes,
    pitch: { before: a.shown.length, after: b.shown.length, omittedBefore: a.omitted, omittedAfter: b.omitted,
      gained: b.shown.filter((k) => !a.shown.includes(k)), lost: a.shown.filter((k) => !b.shown.includes(k)) },
  };
}
