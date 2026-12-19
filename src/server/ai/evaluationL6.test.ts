import { describe, expect, it } from "vitest";
import { buildMeta } from "../../app/api/meta/meta";
import { answerQuery } from "../../app/api/opportunities/answer";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { sorted } from "../db/snapshot";
import { pitchFacts } from "./pitchFacts";
import { measureL6 } from "./evaluationL6";
import { l6Cases, l6Dataset, ranking } from "./evaluationL6Cases";

const data = sorted(loadDataset("data/seed"));
const run = { data, date: "2026-12-17", version: 7, live: true };
const meta = buildMeta({ data, dataVersion: run.version, pendingProposalCount: 0 });
const engine = (query: Query) => {
  const answer = answerQuery(query, { data, dataVersion: run.version }, run.date);
  if (!answer.ok) throw Error(answer.message);
  return answer.value;
};
const first = l6Cases[0];
if (first.kind !== "strict") throw Error();

describe("L6 handoff", () => {
  it("keeps the four held-out rankings and does not accept a different catalogue", () => {
    expect(l6Cases).toHaveLength(16);
    expect(l6Cases.filter((item) => item.set === "control").map((item) => item.id))
      .toEqual(["l6-ro-9", "l6-ro-10", "l6-ro-11", "l6-ro-12"]);
    expect(l6Dataset(meta).projects).toHaveLength(354);
    expect(() => l6Dataset({ ...meta, projects: meta.projects.slice(1) })).toThrow("differs");
  });

  it.each(l6Cases.slice(0, 14))("$id reproduces dated results, including order and supporting credits", async (item) => {
    const row = await measureL6(item, async (path, body) => {
      expect(path).toBe("/api/opportunities");
      return engine((body as { query: Query }).query);
    }, { ...run, live: false });
    expect(row.results && row.evidence).toBe(true);
    if ("anchorId" in item) {
      expect(row.ranking).toEqual(item.expected);
      expect(row.pitchEvidence).toBe(true);
      expect(row.order && row.scores).toBe(true);
    } else if (item.kind === "facts") expect(row.entries).toEqual(item.expected);
  });

  it("keeps an unrelated recent show out of the required shared credits while preserving the connection path", () => {
    const item = l6Cases[4];
    if (item.kind !== "strict") throw Error();
    const { query } = item;
    const opportunity = engine(query).opportunities.find((o) => o.id === "tal_antonia")!;
    const facts = pitchFacts({ query, opportunity, language: "ro", dataVersion: run.version }, data, run.date);
    const shared = facts.split("Direct work together and credited roles:\n")[1].split("\n\n")[0];
    expect(shared).toContain("Iubirea mea");
    expect(shared).not.toContain("Testul Poligraf");
    expect(facts).toMatch(/connection: .*Testul Poligraf/);
  });

  it("regenerates rankings on another date without overwriting the dated fixture", () => {
    const date = "2017-01-01";
    expect(ranking(first, data, date)).toEqual(runEngine(first.query, data, date).opportunities.map(({ id, score }) => ({ id, score })));
    expect(ranking(first, data, date)).not.toEqual(first.expected);
  });

  it("sends only the question to Interpret and only the actual first result to Pitch", async () => {
    const answer = engine(first.query);
    const calls: string[] = [];
    const result = await measureL6(first, async (path, body) => {
      calls.push(path);
      if (path === "/api/ai/interpret") {
        expect(body).toEqual({ text: first.text, language: "ro" });
        return { query: first.query, warnings: [] };
      }
      if (path === "/api/opportunities") return answer;
      expect(body).toEqual({ opportunity: answer.opportunities[0], query: first.query, language: "ro", dataVersion: 7 });
      return { pitch: { title: "Test", text: "Feli și Smiley." }, cached: false };
    }, run);
    expect(calls).toEqual(["/api/ai/interpret", "/api/opportunities", "/api/ai/pitch"]);
    expect(result).toMatchObject({ pass: true, pitchEvidence: true, cached: false });
  });

  it("distinguishes order, scores and identical results for different restrictions", async () => {
    const answer = engine(first.query);
    const offline = { ...run, live: false };
    const reversed = await measureL6(first, async () => ({ ...answer, opportunities: [...answer.opportunities].reverse() }), offline);
    expect(reversed).toMatchObject({ pass: false, results: true, order: false, scores: true });
    const changed = await measureL6(first, async () => ({ ...answer,
      opportunities: answer.opportunities.map((o) => ({ ...o, score: o.score + 1 })) }), offline);
    expect(changed).toMatchObject({ pass: false, results: true, order: true, scores: false });
    const worked = l6Cases[7];
    if (worked.kind !== "worked") throw Error();
    const wrong = await measureL6(l6Cases[6], async (path) => {
      if (path === "/api/ai/interpret") return { query: worked.query, warnings: [] };
      if (path === "/api/opportunities") return engine(worked.query);
      return { pitch: { title: "Test", text: "Test" }, cached: false };
    }, run);
    expect(wrong).toMatchObject({ pass: false, results: true, exactQuery: false });
  });

  it("rejects series-only evidence even when the guest IDs agree", async () => {
    const item = l6Cases[12];
    if (item.kind !== "facts") throw Error();
    const answer = engine(item.query);
    answer.facts![0].credits[0].projectId = "prj_fain_si_simplu";
    expect(await measureL6(item, async () => answer, { ...run, live: false }))
      .toMatchObject({ results: true, evidence: false, pass: false });
  });

  it.each(l6Cases.filter((item) => item.kind === "pause"))("$id requires an explicit limitation, never calls Pitch or treats zero results as proof", async (item) => {
    const expected = item.reason === "compilation" ? "pair_history" : "missing_credits";
    for (const reason of [expected, "clarify", undefined, null]) {
      const paused = reason !== null;
      const row = await measureL6(item, async (path) => {
        if (path === "/api/opportunities" && !paused) {
          return { ...engine(first.query), facts: [], opportunities: [] };
        }
        expect(path).toBe("/api/ai/interpret");
        return { query: fillQueryDefaults({ intent: "facts", unverified: paused ? [item.text] : [] }),
          warnings: reason ? [{ code: "out_of_scope", params: { reason } }] : [] };
      }, run);
      expect(row.pass).toBe(reason === expected);
      expect(row.limitation).toBe(reason ?? undefined);
      expect(row.ids).toEqual(paused ? undefined : []);
    }
  });

  it.each(["ai_timeout", "ai_invalid_output"])("retains the ranking on Pitch %s and rejects a different Data Version", async (code) => {
    const row = await measureL6(first, async (path) => {
      if (path === "/api/ai/interpret") return { query: first.query, warnings: [] };
      if (path === "/api/opportunities") return engine(first.query);
      throw Error(code);
    }, run);
    expect(row).toMatchObject({ results: true, pass: false, error: "pitch: " + code });
    await expect(measureL6(first, async () => engine(first.query), { ...run, live: false, version: 8 }))
      .rejects.toThrow("Data Version changed");
  });
});

it.each(["tal_smiley", "tal_connect_r"])("retains the vocal credit on %s's lower-ranked cards without increasing the credit limit", (id) => {
  for (const item of l6Cases.slice(4, 6)) {
    if (!("anchorId" in item)) throw Error();
    const { query } = item;
    const opportunity = engine(query).opportunities.find((o) => o.id === id)!;
    const facts = pitchFacts({ query, opportunity, language: "en", dataVersion: run.version }, data, run.date);
    const shared = facts.split("Direct work together and credited roles:\n")[1].split("\n\n")[0].split("\n");
    expect(facts.indexOf("Direct work together and credited roles:")).toBeGreaterThan(facts.indexOf("Formats that already exist"));
    expect(shared).toHaveLength(item.kind === "strict" ? 1 : 2);
    const recording = shared.find((line) => line.includes("Combinația"));
    expect(recording).toContain("Alex Velea: Lead");
    expect(recording).toContain(id === "tal_smiley" ? "Smiley: Lead" : "Connect-R: Lead");
    if (item.kind === "worked") expect(shared[0]).toContain(id === "tal_smiley" ? "Vacanță all inclusive" : "Testul Poligraf");
  }
});

it("does not reserve a music slot for a production credit or for a recording outside the time filter", () => {
  const item = l6Cases[5];
  if (item.kind !== "worked") throw Error();
  const projectId = "prj_combinatia";
  const member = "tal_connect_r";
  const sample = structuredClone(data);
  const old = sample.projectTalents.find((c) => c.projectId === projectId && c.talentId === member)!;
  old.role = "producer";
  const window = fillQueryDefaults({ anchorType: "talent", anchorId: item.anchorId,
    condition: { history: { withTalentId: item.anchorId, link: "direct", from: "2026-01-01" } } });
  for (const [query, catalogue] of [[item.query, sample], [window, data]] as const) {
    const opportunity = engine(query).opportunities.find((o) => o.id === member)!;
    const facts = pitchFacts({ query, opportunity, language: "ro", dataVersion: run.version }, catalogue, run.date);
    const shared = facts.split("Direct work together and credited roles:\n")[1].split("\n\n")[0];
    expect(shared).not.toContain("Combinația");
    expect(shared).toContain("Testul Poligraf");
    expect(shared).toContain("Fain & Simplu #292");
  }
});
