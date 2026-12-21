import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import type { Condition, HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { buildMeta } from "../../app/api/meta/meta";
import { evaluationCases } from "./evaluationCases";
import { measure, summarize } from "./evaluation";
import { sameFactFilters } from "./evaluationFilters";

const fixture = testData({
  talents: [{ id: "a", platforms: ["youtube"], energyLevel: "high" },
    { id: "b", platforms: ["tiktok"], energyLevel: "low" }, { id: "c" }],
  projects: [
    { id: "a1", status: "active", startDate: "2026-03-01", talents: [["a", "lead"]] },
    { id: "b1", status: "finished", startDate: "2025-03-01", talents: [["b", "featured"]] },
  ],
});
const q = (condition: Condition) => fillQueryDefaults({ intent: "facts", condition });
const h = (history: HistoryFilter) => ({ history });
const ids = (c: Condition) => runEngine(q(c), fixture, "2026-12-21").facts!.map(r => r.talentId);
const high: Condition = { field: "energyLevels", value: "high" };
const youtube: Condition = { field: "platforms", value: "youtube" };
const tiktok: Condition = { field: "platforms", value: "tiktok" };

it("recognizes reordered lists, nested logic and De Morgan without assuming complete profiles", () => {
  const either = { or: [youtube, { or: [tiktok, youtube] }] };
  expect(sameFactFilters(q(either), fillQueryDefaults({ intent: "facts", platforms: ["tiktok", "youtube"] }))).toBe(true);
  const a = { not: { or: [either, high] } };
  const b = { and: [{ not: high }, { not: youtube }, { not: tiktok }] };
  expect(sameFactFilters(q(a), q(b))).toBe(true);
  expect(ids(a)).toEqual(ids(b));
  expect(ids({ or: [high, { not: high }] }).sort()).toEqual(["a", "b"]);
  expect(sameFactFilters(q({ or: [high, { not: high }] }), fillQueryDefaults({ intent: "facts" }))).toBe(false);
});

it("normalizes the scope and count defaults and role sets without mutating either filter", () => {
  const a = q({ not: h({ projectId: "a1", roles: ["lead", "featured"] }) });
  const b = q(h({ projectId: "a1", scope: "tree", max: 0, roles: ["featured", "lead"] }));
  const before = structuredClone(a);
  expect(sameFactFilters(a, b)).toBe(true);
  expect(a).toEqual(before);
  expect(sameFactFilters(q(h({ max: 1 })), q({ not: h({ min: 2 }) }))).toBe(true);
  expect(sameFactFilters(q(h({ max: 1 })), q(h({ min: 1, max: 1 })))).toBe(false);
});

it.each<[Condition, Condition]>([
  [{ and: [high, tiktok] }, { or: [high, tiktok] }],
  [{ not: high }, high],
  [h({ status: "active" }), h({ status: "finished" })],
  [h({ from: "2026-01-01" }), h({ from: "2025-01-01" })],
  [h({ roles: ["lead"] }), h({ roles: ["featured"] })],
  [h({ min: 1 }), h({ min: 2 })],
  [h({ projectId: "a1" }), h({ projectId: "a1", scope: "descendants" })],
])("rejects different predicates with a concrete counterexample %#", (a, b) => {
  expect(ids(a)).not.toEqual(ids(b));
  expect(sameFactFilters(q(a), q(b))).toBe(false);
});

const data = loadDataset("data/seed");
const meta = buildMeta({ data, dataVersion: 9, pendingProposalCount: 0 });

it("reports an extra internal restriction on catalogue 92 even when names agree", () => {
  const [item] = evaluationCases(meta, "ro", "catalogue", [92]);
  if (item.kind !== "facts") throw Error();
  const extra = { ...item.query, includeExternal: false };
  expect(runEngine(item.query, data, "2026-12-21").facts).toEqual(runEngine(extra, data, "2026-12-21").facts);
  expect(sameFactFilters(item.query, extra)).toBe(false);
});

it("keeps an unnecessary refusal separate from a valid pause and a missed pause", async () => {
  const [answerable, unsupported] = evaluationCases(meta, "ro", "scenarios", [1, 7]);
  const check = (item: typeof answerable, paused: boolean) => measure(item, async path => {
    expect(path).toBe("/api/ai/interpret");
    return { query: fillQueryDefaults({ unverified: paused ? [item.text] : [] }), warnings: [] };
  }, 9, true);
  const rows = await Promise.all([check(answerable, true), check(unsupported, true), check(unsupported, false)]);
  expect(summarize(rows)).toMatchObject({ passed: 1, errors: 0, refusals: { unexpected: 1, justified: 1, missedOrWrongReason: 1 } });
});
