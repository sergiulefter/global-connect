import { expect, it } from "vitest";
import { buildMeta } from "../../app/api/meta/meta";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { compareFacts, measure, summarize } from "./evaluation";
import { evaluationCases } from "./evaluationCases";

const data = loadDataset("data/seed");
const meta = buildMeta({ data, dataVersion: 6, pendingProposalCount: 0 });
const scenarios = evaluationCases(meta, "ro", "scenarios");

it.each(["ro", "plain", "en"] as const)("builds all 117 independent controls and editorial cases for %s", (variant) => {
  const catalogue = evaluationCases(meta, variant, "catalogue");
  const extra = evaluationCases(meta, variant, "scenarios");
  expect(catalogue).toHaveLength(100);
  expect(extra).toHaveLength(17);
  for (const item of [...catalogue, ...extra]) {
    expect(item.text.length).toBeGreaterThan(5);
    expect(item.text).not.toContain("undefined");
    if (variant === "plain") expect(item.text).not.toMatch(/[ăâîșț]/i);
  }
  for (const item of extra) if (item.kind === "facts") {
    const actual = runEngine(item.query, data, "2026-12-17").facts!.map((f) => f.talentId);
    expect(actual).toEqual([...item.expected].sort());
  }
});

it("carries the actual prior Query into a refinement and never supplies expected answers", async () => {
  const first = scenarios[0], second = scenarios[1];
  if (first.kind !== "facts" || second.kind !== "facts") throw Error();
  const prior = { ...first.query, platforms: ["youtube" as const] };
  const sent: unknown[] = [];
  const result = await measure(second, async (path, body) => {
    sent.push(body);
    if (path === "/api/ai/interpret") return { query: sent.length === 1 ? prior : second.query, warnings: [] };
    expect(path).toBe("/api/opportunities");
    return { ...runEngine(second.query, data, "2026-12-17"), anchor: null, dataVersion: 6, query: second.query };
  }, 6, true);
  expect(sent[0]).toEqual({ text: first.text, language: "ro" });
  expect(sent[1]).toEqual({ text: second.text, language: "ro", current: prior });
  expect(result.refinement).toBe(true);
});

it("distinguishes identical ids from identical conditions and rejects version drift", async () => {
  const first = scenarios[0];
  if (first.kind !== "facts") throw Error();
  const other = fillQueryDefaults({ intent: "facts" });
  expect(compareFacts(first, other, first.expected)).toMatchObject({ results: true, exactQuery: false, identities: false, pass: false });
  await expect(measure(first, async () => ({ ...runEngine(first.query, data, "2026-12-17"),
    anchor: null, dataVersion: 7, query: first.query }), 6, false)).rejects.toThrow("Data Version changed");
});

it("distinguishes a paused unsupported request from a broad ranking", async () => {
  const results = [];
  for (const unverified of [[scenarios[6].text], []]) {
    results.push(await measure(scenarios[6], async () => ({ query: fillQueryDefaults({ unverified }), warnings: [] }), 6, true));
  }
  expect(summarize(results).metrics.paused).toEqual({ passed: 1, checked: 2 });
});
