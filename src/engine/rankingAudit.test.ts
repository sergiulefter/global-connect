import { strict as assert } from "node:assert";
import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import { projectTypeSchema } from "../shared/enums";
import type { Component, Opportunity } from "../shared/opportunity";
import { parseQuery, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";

const seed = loadDataset("data/seed");
const date = "2026-12-27";
const projects: QueryInput = { anchorType: "talent", anchorId: "tal_selly", additionalTalentIds: ["tal_smiley"], resultType: "projects" };

function search(input: QueryInput, limit = 10) {
  const parsed = parseQuery(input);
  if (!parsed.success) throw new Error(parsed.issues.join(", "));
  // Only the offline audit looks past the public ten-card cut.
  return runEngine({ ...parsed.query, limit }, seed, date).opportunities;
}

const points = (card: Opportunity, component: Component) => card.reasons.find(r => r.component === component)!.points;
const reach = (card: Opportunity) => card.members.reduce((sum, m) => sum + (m.reach ?? 0), 0);
const decision = (a: Opportunity, b: Opportunity) =>
  a.score !== b.score ? "score" : reach(a) !== reach(b) ? "reach" : "id";

it("scores the fixed pair separately from its introductions to each Project team", () => {
  const rows = search(projects);
  const bt = rows.find(o => o.id === "prj_bt_talks")!;
  const fain = rows.find(o => o.id === "prj_fain_si_simplu")!;
  // The paths to the hosts differ. The scored pair is Selly and Smiley on both cards.
  expect(bt.connectionPaths.map(p => p.distance)).toEqual([1, 2, 2]);
  expect(fain.connectionPaths.map(p => p.distance)).toEqual([1, 2, 1]);
  expect(bt.reasons.find(r => r.component === "connection")).toEqual(fain.reasons.find(r => r.component === "connection"));
  expect(bt.reasons.find(r => r.component === "audience")).toMatchObject({ applicable: false, points: 10 });
  expect(bt.score - fain.score).toBe(points(bt, "audience") - points(fain, "audience"));
  expect(search({ ...projects, anchorId: "tal_smiley", additionalTalentIds: ["tal_selly"] })).toEqual(rows);
  expect(search({ ...projects, simultaneous: true }).some(o => o.id === bt.id)).toBe(false);
});

it("breaks the first-place tie for NANE by Reach without awarding points for it", () => {
  const input = { anchorType: "talent", anchorId: "tal_nane" } as const;
  const [first, second] = search(input);
  expect([first.id, second.id, decision(first, second)]).toEqual(["tal_selly", "tal_emaa", "reach"]);
  const swapped = structuredClone(seed);
  const a = swapped.talents.find(t => t.id === first.id)!;
  const b = swapped.talents.find(t => t.id === second.id)!;
  [a.reach, b.reach] = [b.reach, a.reach];
  const query = parseQuery(input);
  assert(query.success);
  const result = runEngine(query.query, swapped, date).opportunities;
  expect(result[0].id).toBe(second.id);
  for (const card of [first, second]) {
    expect(result.find(o => o.id === card.id)).toMatchObject({ score: card.score, reasons: card.reasons });
  }
});

// RANKING_AUDIT=1 npx vitest run src/engine/rankingAudit.test.ts --reporter=verbose
// Keep measurements descriptive. New catalogue evidence should change them.
function measure(input: QueryInput) {
  const group = input.resultType === "groups";
  const all = search(input, group ? 11 : seed.talents.length);
  const top = search(input);
  assert.deepEqual(top, all.slice(0, 10));
  const label = input.anchorId ?? input.projectType ?? "all";
  if (!top.length) return { label, empty: true };
  for (const [i, b] of all.entries()) {
    if (!i) continue;
    const a = all[i - 1];
    assert(a.score > b.score || (a.score === b.score &&
      (reach(a) > reach(b) || (reach(a) === reach(b) && a.id < b.id))), label);
  }
  const boundary = (n: number) => all[n] ? decision(all[n - 1], all[n]) : null;
  const first = top[0];
  const openIds = (o: Opportunity) => o.members.map(m => m.id).filter(id => id !== input.anchorId);
  const core = group && top.length >= 3
    ? openIds(first).filter(id => top.slice(1, 3).every(o => openIds(o).includes(id))) : [];
  const repeated = group && openIds(first).length > 1
    ? top.slice(1).filter(o => openIds(o).filter(id => !openIds(first).includes(id)).length === 1) : [];
  // A diagnostic only. Re-sort the complete eligible list without home points.
  const withoutHome = (o: Opportunity) => o.score - points(o, "home");
  const alternate = group ? null : all.toSorted((a, b) => withoutHome(b) - withoutHome(a) ||
    reach(b) - reach(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0].id;
  return {
    label, first: boundary(1), third: boundary(3), tenth: boundary(10),
    distinctScores: new Set(top.map(o => o.score)).size,
    tiedLeaders: group ? null : all.filter(o => o.score === first.score).length,
    missingReach: top.filter(o => o.members.some(m => m.reach === null && m.id !== input.anchorId)).length,
    neutralPoints: first.reasons.filter(r => !r.applicable).reduce((sum, r) => sum + r.points, 0),
    alternate, core, changedOne: repeated.length, secondChangesOne: repeated.includes(top[1]),
    rows: top.map(o => ({ id: o.id, score: o.score, reach: reach(o), home: points(o, "home") })),
  };
}

// Set RANKING_AUDIT=json for per-Anchor rows and placement evidence.
it.runIf(["1", "json"].includes(process.env.RANKING_AUDIT ?? ""))("audits score, Reach, id and repeated members at the visible cuts", () => {
  const talent = (anchorId: string) => ({ anchorType: "talent", anchorId } as const);
  const group = (groupSize: 2 | 3) => ({ resultType: "groups", groupSize } as const);
  const targets = seed.projects.filter(p => p.type === "video_series" || seed.projectRoles.some(r => r.projectId === p.id));
  const report = {
    people: seed.talents.map(t => measure(talent(t.id))),
    pairs: seed.talents.map(t => measure({ ...talent(t.id), ...group(2) })),
    trios: seed.talents.map(t => measure({ ...talent(t.id), ...group(3) })),
    project: targets.map(p => measure({ anchorType: "project", anchorId: p.id })),
    genre: seed.genres.map(g => measure({ anchorType: "genre", anchorId: g.id })),
    segment: seed.audienceSegments.map(s => measure({ anchorType: "segment", anchorId: s.id })),
    open: [null, ...projectTypeSchema.options].map(projectType => measure({ resultType: "people", projectType })),
    groups: [measure(group(2)), measure(group(3))],
  };
  if (process.env.RANKING_AUDIT === "json") {
    const placements = [search(projects), search({ ...projects, connectionPreference: "proven" })];
    process.stdout.write("RANKING_AUDIT " + JSON.stringify({ ...report, placements }) + "\n");
    return;
  }
  console.table(Object.entries(report).map(([family, rows]) => ({
    family, searches: rows.length, empty: rows.filter(r => r.empty).length,
    firstByReach: rows.filter(r => r.first === "reach").length,
    firstById: rows.filter(r => r.first === "id").length,
    tiedAtThree: rows.filter(r => r.third === "reach" || r.third === "id").length,
    tiedAtTen: rows.filter(r => r.tenth === "reach" || r.tenth === "id").length,
    secondChangesOne: rows.filter(r => r.secondChangesOne).length,
    sharedPartnerInTopThree: rows.filter(r => r.core?.length).length,
    differentFirstWithoutHome: rows.filter(r => r.alternate && r.alternate !== r.rows?.[0].id).length,
  })));
}, 60_000);
