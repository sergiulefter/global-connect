import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";

async function lookup(question: string) {
  const model = fakeModel();
  const result = interpretAnswerSchema.parse(await interpret(question, data, date, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(result.warnings).toEqual([]);
  return runEngine(result.query, data, date).facts!;
}

it.each([
  ["Cine a fost invitat în episodul 292 din Fain & Simplu?", "prj_fs_292", ["tal_alex_velea","tal_connect_r","tal_smiley"]],
  ["Cine a fost invitat la Fain si Simplu #299?", "prj_fs_299", ["tal_deliric"]],
  ["Who was a guest in M.C.N. Podcast season 2 episode 9?", "prj_mcn_2025_s2ep09", ["tal_catalin_bordea"]],
  ["Cine a prezentat iUmor sezonul 14 episodul 7?", "prj_iumor_s14_ep07", ["tal_dan_badea"]],
  ["Who hosted DA BRAVO #99?", "prj_da_bravo_ep_99", ["tal_mihai_bobonete"]],
  ["Who was a guest in episode 99 of DA BRAVO?", "prj_da_bravo_ep_99", ["tal_costel_bojog","tal_vio_dragu"]],
  ["Cine a fost invitat în ep. 12 din Acasă la Măruță?", "prj_am_12", ["tal_irina_rimes"]],
  ["Who appeared on Fain & Simplu #1?", "prj_fs_1", ["tal_bromania","tal_mihai_morar"]],
])("resolves the credited roles and exact episode for %s", async (question, projectId, ids) => {
  const rows = await lookup(question);
  expect(rows.map((r) => r.talentId)).toEqual(ids);
  expect(rows.every((r) => r.credits.length === 1 && r.credits[0].projectId === projectId)).toBe(true);
});

it.each(["Who appeared in episode 9 of M.C.N. Podcast?", "Cine a fost în episodul 999 din Fain & Simplu?",
  "Who appeared on BigBro #292?"])("does not guess for %s", async (question) => {
  const result = await interpret(question, data, date, fakeModel().callModel);
  expect(result.query.unverified).toEqual([question]);
  expect(result.warnings[0].params).toEqual({ reason: "clarify" });
});

it("lets the model resolve a series it knows, but never another episode number", () => {
  const answer = (projectId: string) => ({ intent: "facts", condition: { history: { projectId, roles: ["host"] } } });
  const schema = interpretedSchema(data, "Who hosted episode 292?");
  expect(schema.safeParse(answer("prj_fs_292")).success).toBe(true);
  expect(schema.safeParse(answer("prj_fs_299")).success).toBe(false);
  expect(schema.safeParse(answer("prj_fain_si_simplu")).success).toBe(false);
});

it("validates the episode id without discarding other criteria or accepting another episode", async () => {
  const question = "Who appeared in episode 292 of Fain & Simplu and is on TikTok?";
  const answer = (projectId: string) => ({ intent: "facts", platforms: ["tiktok"], condition: { history: { projectId } } });
  const schema = interpretedSchema(data, question);
  expect(schema.safeParse(answer("prj_fs_299")).success).toBe(false);
  const model = fakeModel(answer("prj_fain_si_simplu"), answer("prj_fs_292"));
  const { query } = await interpret(question, data, date, model.callModel);
  expect(model.sent).toHaveLength(2);
  expect(query).toMatchObject({ platforms: ["tiktok"], condition: { history: { projectId: "prj_fs_292" } } });
});

it.each(["Cu cine a fost Smiley în același episod Fain & Simplu?", "Who was with Smiley in the same episode of Fain & Simplu?"])(
  "includes the host and other guests by default for %s", async (question) => {
    const rows = await lookup(question);
    expect(rows.map((r) => [r.talentId,r.credits[0].role])).toEqual([
      ["tal_alex_velea","guest"], ["tal_connect_r","guest"], ["tal_mihai_morar","host"],
    ]);
    expect(rows.every((r) => r.credits[0].collaborators[0]?.talentId === "tal_smiley")).toBe(true);
  });

it("limits only the requested side to guests", async () => {
  const rows = await lookup("Ce invitați au fost cu Smiley în același episod din Fain & Simplu?");
  expect(rows.map((r) => r.talentId)).toEqual(["tal_alex_velea","tal_connect_r"]);
  const withHost = await lookup("Which guests were with Mihai Morar in the same episode of Fain & Simplu?");
  expect(withHost.length).toBeGreaterThan(2);
  expect(withHost.every((r) => r.credits.every((c) => c.role === "guest" && c.collaborators[0].role === "host"))).toBe(true);
});

it.each(["Cine a fost invitat și la Mihai Morar, și la Cătălin Măruță?",
  "Who was a guest on both Mihai Morar's and Cătălin Măruță's shows?"])("requires guest credits in both shows for %s", async (text) => {
  const rows = await lookup(text);
  expect(rows.map((r) => [r.talentId,r.credits.map((c) => c.projectId).sort()])).toEqual([["tal_irina_rimes",["prj_am_12","prj_fs_143"]]]);
});

it.each([
  ["Au fost Albert NBN și Speak adversari la Testul Poligraf?", "pair_history"],
  ["Were Albert NBN and Speak opponents on Testul Poligraf?", "pair_history"],
  ["Cine a produs Doar vina ta și cine a produs videoclipul?", "missing_credits"],
  ["Who produced the song and who produced the music video?", "missing_credits"],
])("pauses instead of returning unrelated names or an empty list for %s", async (text, reason) => {
  const model = fakeModel();
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(0);
  expect(result.warnings[0].params).toEqual({ reason });
  expect(result.query.unverified).toEqual([text]);
});

it("lets Interpret use the previous series for an episode-only follow-up", async () => {
  const prior = await interpret("Who appeared on Fain & Simplu #1?", data, date, fakeModel().callModel);
  const model = fakeModel({ mode: "refine", condition: { history: { projectId: "prj_fs_292" } } });
  const result = await interpret("Who appeared in episode 292?", data, date, model.callModel, undefined, prior.query);
  expect(model.sent).toHaveLength(1);
  expect(result.query.condition).toEqual({ history: { projectId: "prj_fs_292" } });
});

it("requires individual Testul Poligraf episodes for Albert and distinguishes a compilation lookup", async () => {
  const credits = await lookup("Cu cine a fost Albert NBN în același episod din Testul Poligraf?");
  expect(credits.map((f) => [f.talentId, f.credits.length])).toEqual([["tal_selly", 3]]);
  expect(await lookup("Which guests were with Albert NBN in the same episode of Testul Poligraf?")).toEqual([]);
  for (const text of ["Cine apare în Testul Poligraf Best Of?", "Who appeared in the Best Of of Testul Poligraf?"]) {
    const archive = await lookup(text);
    expect(archive).toHaveLength(4);
    expect(archive.every((f) => f.credits[0].appearanceOnly === "compilation")).toBe(true);
  }
});

it("pauses when only a series credit documents the guest", async () => {
  const text = "Cu cine a fost Micutzu în același episod din Între Show-uri?";
  const model = fakeModel();
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(0);
  expect(result.warnings[0]?.params).toEqual({ reason: "missing_episode" });
  expect(result.query.unverified).toEqual([text]);
});

it("counts a guest Role on the episode even if the model supplied a profile Role", async () => {
  const question = "Ce invitați au apărut în cel puțin două episoade din DA BRAVO?";
  const model = fakeModel({ intent: "facts", roles: ["guest"], condition: {
    history: { projectId: "prj_da_bravo_bobonete", scope: "descendants", types: ["episode"], min: 2 },
  } });
  const result = await interpret(question, data, date, model.callModel);
  expect(result.query.roles).toEqual([]);
  expect(result.query.condition).toMatchObject({ history: { roles: ["guest"], min: 2 } });
});
