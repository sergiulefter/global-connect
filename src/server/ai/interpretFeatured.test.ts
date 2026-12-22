import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { evaluationCases } from "./evaluationCases";
import { interpretedSchema } from "./interpret";
import { buildMeta } from "../../app/api/meta/meta";

const data = loadDataset("data/seed");
const date = "2026-12-22";
const tag = "skl_music_feature_credit";
const label = { field: "skillIds", value: tag };
const meta = buildMeta({ data, dataVersion: 9, pendingProposalCount: 0 });
const query = (text: string, fields: object) => interpretedSchema(data, text).parse({ intent: "facts", ...fields }).query;

it.each(["ro", "plain", "en"] as const)("supplies the recorded featured credits in %s even without Skill tags", variant => {
  const [item] = evaluationCases(meta, variant, "scenarios", [17]);
  if (item.kind !== "facts") throw Error("Expected factual control");
  const sample = { ...data, talentSkills: data.talentSkills.filter(c => c.skillId !== tag) };
  for (const fields of [{ skillIds: [tag] }, { condition: label }, { roles: ["featured"] },
    { condition: { history: { types: ["song", "music_video"] } } }]) {
    const q = query(item.text, fields);
    expect(q).toEqual(item.query);
    const rows = runEngine(q, sample, date).facts!;
    expect(rows.map(r => r.talentId).sort()).toEqual([...item.expected].sort());
    expect(rows).toHaveLength(19);
    for (const row of rows) {
      expect(row.credits.length).toBeGreaterThan(0);
      expect(row.credits.every(c => c.role === "featured" && ["song", "music_video"].includes(c.type))).toBe(true);
    }
  }
});

it("keeps the date and requested format on the same credit and preserves separate skills", () => {
  const q = query("Cine a fost featuring pe o piesă după 2020 și cântă live?", {
    skillIds: [tag, "skl_live_singing"], condition: { history: { from: "2021-01-01" } },
  });
  expect(q.skillIds).toEqual(["skl_live_singing"]);
  expect(q.condition).toEqual({ history: { from: "2021-01-01", types: ["song"], roles: ["featured"] } });
});

it("keeps alternatives and exclusions local", () => {
  const film = { history: { types: ["film"] } };
  const q = query("Who has no featured credit on a music video or has film credits?", { condition: { or: [{ not: label }, film] } });
  expect(q.condition).toEqual({ or: [{ not: { history: { types: ["music_video"], roles: ["featured"] } } }, film] });
});

it.each(["ro", "plain", "en"] as const)("keeps requests for the Skill in %s as profile lookups", variant => {
  for (const c of evaluationCases(meta, variant, "catalogue", [22, 46])) {
    const q = query(c.text, { skillIds: [tag] });
    expect(q.skillIds).toEqual([tag]);
    expect(q.condition).toBeNull();
  }
});

it("does not turn a missing featured credit into a required one", () => {
  const q = query("Who has no featured credit on a song?", { skillIds: [tag] });
  expect(q.condition).toEqual({ history: { types: ["song"], roles: ["featured"], max: 0 } });
});

it("retains the platform on a factual follow-up with an implicit intent", () => {
  const prior = query("Cine are TikTok?", { platforms: ["tiktok"] });
  const result = interpretedSchema(data, "Dintre ei, cine a fost featuring pe o piesă?", prior)
    .parse({ mode: "refine", skillIds: [tag] }).query;
  expect(result.intent).toBe("facts");
  expect(result.platforms).toEqual(["tiktok"]);
  expect(result.condition).toEqual({ history: { types: ["song"], roles: ["featured"] } });
});
