import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const facts = (history: object) => ({ intent: "facts", condition: { history } });

async function lookup(question: string, output: object) {
  const result = await interpret(question, data, date, fakeModel(output).callModel);
  expect(result.warnings).toEqual([]);
  return runEngine(result.query, data, date).facts!;
}

it.each([
  ["Cine a fost invitat în episodul 292 din Fain & Simplu?", "prj_fs_292", "prj_fs_299"],
  ["Who was a guest in M.C.N. Podcast season 2 episode 9?", "prj_mcn_2025_s2ep09", "prj_mcn_podcast"],
  ["Cine a prezentat iUmor sezonul 14 episodul 7?", "prj_iumor_s14_ep07", "prj_iumor"],
  ["Who appeared on Fain & Simplu #1?", "prj_fs_1", "prj_fs_143"],
])("takes only the numbered episode of the question for %s", (question, projectId, wrong) => {
  const schema = interpretedSchema(data, question);
  expect(schema.safeParse(facts({ projectId })).success).toBe(true);
  expect(schema.safeParse(facts({ projectId: wrong })).success).toBe(false);
});

it.each(["Who appeared in episode 9 of M.C.N. Podcast?", "Cine a fost în episodul 999 din Fain & Simplu?"])(
  "does not guess for %s", async (question) => {
    const guess = facts({ projectId: "prj_fs_299" });
    const result = await interpret(question, data, date, fakeModel(guess, guess).callModel);
    expect(result.query.unverified).toEqual([question]);
    expect(result.warnings[0].params).toEqual({ reason: "clarify" });
  });

it("lets the model resolve a series it knows, but never another episode number", () => {
  const schema = interpretedSchema(data, "Who hosted episode 292?");
  for (const [projectId, ok] of [["prj_fs_292", true], ["prj_fs_299", false], ["prj_fain_si_simplu", false]] as const) {
    expect(schema.safeParse(facts({ projectId, roles: ["host"] })).success).toBe(ok);
  }
});

it("validates the episode id without discarding other criteria or accepting another episode", async () => {
  const question = "Who appeared in episode 292 of Fain & Simplu and is on TikTok?";
  const answer = (projectId: string) => ({ ...facts({ projectId }), platforms: ["tiktok"] });
  const model = fakeModel(answer("prj_fain_si_simplu"), answer("prj_fs_292"));
  const { query } = await interpret(question, data, date, model.callModel);
  expect(model.sent).toHaveLength(2);
  expect(query).toMatchObject({ platforms: ["tiktok"], condition: { history: { projectId: "prj_fs_292" } } });
});

it("requires individual Testul Poligraf episodes for shared episodes and keeps the compilation apart", async () => {
  const shared = { projectId: "prj_testul_poligraf", scope: "descendants", types: ["episode"], withTalentId: "tal_albert_nbn" };
  const credits = await lookup("Cu cine a fost Albert NBN în același episod din Testul Poligraf?", facts(shared));
  expect(credits.map((f) => [f.talentId, f.credits.length])).toEqual([["tal_selly", 3]]);
  const archive = await lookup("Cine apare în Testul Poligraf Best Of?", facts({ projectId: "prj_poligraf_best_of_prieteni", scope: "self" }));
  expect(archive).toHaveLength(4);
  expect(archive.every((f) => f.credits[0].appearanceOnly === "compilation")).toBe(true);
});

it("requires a guest credit in both shows", async () => {
  const guest = (projectId: string) => ({ history: { projectId, scope: "descendants", types: ["episode"], roles: ["guest"] } });
  const rows = await lookup("Cine a fost invitat și la Mihai Morar, și la Cătălin Măruță?",
    { intent: "facts", condition: { and: [guest("prj_fain_si_simplu"), guest("prj_acasa_la_maruta")] } });
  expect(rows.map((r) => [r.talentId, r.credits.map((c) => c.projectId).sort()])).toEqual([["tal_irina_rimes", ["prj_am_12", "prj_fs_143"]]]);
});

it("counts a guest Role on the episode even if the model supplied a profile Role", async () => {
  const question = "Ce invitați au apărut în cel puțin două episoade din DA BRAVO?";
  const model = fakeModel({ roles: ["guest"], ...facts({ projectId: "prj_da_bravo_bobonete", scope: "descendants", types: ["episode"], min: 2 }) });
  const result = await interpret(question, data, date, model.callModel);
  expect(result.query.roles).toEqual([]);
  expect(result.query.condition).toMatchObject({ history: { roles: ["guest"], min: 2 } });
});

it("never broadens a missing numbered episode into all episodes or all guests", async () => {
  const question = "Cine a participat la episodul 999 din Testul Poligraf?";
  const schema = interpretedSchema(data, question);
  for (const payload of [facts({ types: ["episode"] }), { intent: "facts", roles: ["guest"] }]) {
    expect(schema.safeParse(payload).success).toBe(false);
  }
  expect(schema.safeParse({ intent: "facts", unverified: [question] }).success).toBe(true);
  expect(interpretedSchema(data, "Who hosted episode 292 of Testul Poligraf?")
    .safeParse(facts({ projectId: "prj_fs_292" })).success).toBe(false);
});
