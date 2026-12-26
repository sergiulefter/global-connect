import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";
import { inspectQuestion } from "./regressionArchive";
import { scoreEpisode } from "./regressionEpisodes";
import { localRegression } from "./regressionLocal";

const data = loadDataset("data/seed");
const date = "2026-12-25";
const request = localRegression({ data, dataVersion: 11, pendingProposalCount: 0 }, date, false);

async function inspect(id: string, text: string, response: object) {
  const model = fakeModel(response);
  const item = { id, text, family: "episode", reference: fillQueryDefaults({ intent: "facts" }) };
  const row = await inspectQuestion(item, (path, body) => path.endsWith("interpret")
    ? interpret(text, data, date, model.callModel) : request(path, body), 11);
  expect(model.sent).toHaveLength(1);
  expect(scoreEpisode(row, 0).pass).toBe(true);
  return row;
}

it.each([
  ["reguli-fraze-6", "Cine a fost invitat la Fain si Simplu #299?", { projectId: "prj_fs_299", roles: ["guest"] }],
  ["reguli-fraze-12", "Cine a fost invitat în ep. 12 din Acasă la Măruță?", { projectId: "prj_am_12", kind: "episodes", guestOnly: true }],
  ["reguli-fraze-13", "Cine a fost invitat în episodul 292 din Fain & Simplu?", { projectId: "prj_fs_292", kind: "episodes" }],
  ["reguli-fraze-30", "Who hosted DA BRAVO #99?", { projectId: "prj_da_bravo_ep_99", roles: ["host", "co_host"] }],
  ["reguli-fraze-31", "Who was a guest in M.C.N. Podcast season 2 episode 9?", { projectId: "prj_mcn_2025_s2ep09", guestOnly: true }],
  ["reguli-teste-82", "Who hosted episode 292?", { projectId: "prj_fs_292", kind: "episodes", roles: ["host"] }],
  ["reguli-teste-84", "Who appeared in episode 292?", { projectId: "prj_fs_292", guestOnly: true }],
] as const)("recovers the episode and credited Roles for %s", async (id, text, projectFacts) => {
  await inspect(id, text, { projectFacts, unknownNames: [] });
});

it("counts the credited co-host regardless of profile Roles", async () => {
  const projectFacts = { projectId: "prj_iumor_s14_ep07", kind: "episodes", castOnly: false };
  const row = await inspect("reguli-fraze-16", "Cine a prezentat iUmor sezonul 14 episodul 7?", { projectFacts, roles: ["host", "co_host"] });
  expect(row.parsed.query.roles).toEqual([]);
});

it("retains a platform alongside a misplaced episode", async () => {
  const row = await inspect("reguli-teste-83", "Who appeared in episode 292 of Fain & Simplu and is on TikTok?",
    { projectFacts: { projectId: "prj_fs_292" }, platforms: ["tiktok"] });
  expect(row.parsed.query.platforms).toEqual(["tiktok"]);
});

it.each([
  ["Who hosted episode 9?", "prj_mcn_2025_s2ep09"],
  ["Who hosted episode 292 of Unknown Show?", "prj_fs_292"],
  ["Who appeared on Unknown Show #292?", "prj_fs_292"],
  ["Who was a guest on M.C.N. Podcast #9?", "prj_mcn_ep09_bromania"],
  ["Who hosted DA BRAVO #99?", "prj_fs_292"],
])("does not accept an ambiguous or unrelated id for %s", (text, projectId) => {
  const schema = interpretedSchema(data, text);
  expect(schema.safeParse({ projectFacts: { projectId } }).success).toBe(false);
  expect(schema.safeParse({ intent: "facts", condition: { history: { projectId } } }).success).toBe(false);
});

const guess = { intent: "facts", condition: { and: ["prj_bigbro_podcast", "prj_fain_si_simplu"].map(projectId =>
  ({ history: { projectId, scope: "descendants", roles: ["guest"] } })) } };

it.each(["Cine a fost invitat la Micutzu și la Mihai Morar?", "Who was a guest on both Micutzu’s and Mihai Morar’s podcasts?"])(
  "requires both hosts on the credited episodes for %s", async text => {
    const row = await inspect("reguli-teste-197", text, guess);
    const changed = structuredClone(data);
    const host = changed.projectTalents.find(t => t.projectId === "prj_mcn_ep09_bromania" && t.talentId === "tal_micutzu")!;
    host.role = "guest";
    expect(runEngine(row.parsed.query, changed, date).facts?.map(t => t.talentId)).toEqual(["tal_alex_velea"]);
    row.answer!.facts![0].credits[0].collaborators = [];
    expect(scoreEpisode(row, 0).pass).toBe(false);
  });

it("keeps an explicit show narrow and honours OR and exclusions", async () => {
  async function guests(names: string) {
    const { query } = await interpret("Cine a fost invitat la " + names + "?", data, date, fakeModel(guess).callModel);
    return runEngine(query, data, date).facts!.map(f => f.talentId);
  }
  expect(await guests("M.C.N. Podcast și la Mihai Morar")).toEqual(["tal_bromania"]);
  expect(await guests("A fost o Glumă și la Fain & Simplu")).toEqual(["tal_alex_velea"]);
  expect(await guests("Mihai Morar sau la Cătălin Măruță")).toHaveLength(11);
  const excluded = await guests("Mihai Morar dar nu la Micutzu");
  expect(excluded).toHaveLength(6);
  expect(excluded).not.toContain("tal_alex_velea");
  expect(excluded).not.toContain("tal_bromania");
});

it("allows a single guest appearance with two credited hosts", async () => {
  const { query } = await interpret("Cine a fost invitat la Micutzu și la Cătălin Bordea?", data, date, fakeModel(guess).callModel);
  const guest = runEngine(query, data, date).facts!.find(t => t.talentId === "tal_alex_velea");
  expect(guest?.credits).toMatchObject([{ projectId: "prj_afg_ep68_alex_velea", collaborators: [
    { talentId: "tal_catalin_bordea" }, { talentId: "tal_micutzu" },
  ] }]);
});

it("resolves compact initials and seasons while keeping a guest qualifier", async () => {
  await inspect("reguli-fraze-31", "Who appeared on MCN Podcast S2E9 as a guest?", {
    intent: "facts", condition: { history: { projectId: "prj_mcn_2025_s2ep09" } },
  });
});

it("keeps a date qualifier outside a simple host correction", () => {
  const history = { projectId: "prj_fain_si_simplu", from: "2025-01-01", roles: ["guest"] };
  const query = interpretedSchema(data, "Cine a fost invitat la Mihai Morar după 2024?")
    .parse({ intent: "facts", condition: { history } }).query;
  expect(query.condition).toEqual({ history });
});
