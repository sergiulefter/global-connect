import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const anchor = { anchorType: "talent", anchorId: "tal_feli" };
const music = { types: ["song", "music_video"], withTalentId: anchor.anchorId };
const joint = "Recomandă artiști care au cântat o piesă împreună cu Feli.";

it.each([joint, "Suggest artists who have performed a song with Feli."])("requires both singers on the same finished credit for %s", (text) => {
  const { query } = interpretedSchema(data, text).parse({ ...anchor, condition: { history: { ...music, status: "finished",
    roles: ["lead", "featured"], withRoles: ["lead", "featured"] } } });

  const sample = structuredClone(data);
  const old = sample.projectTalents.find((c) => c.talentId === anchor.anchorId && c.projectId === "prj_feli_gelozia")!;
  old.role = "producer";
  expect(runEngine(query, sample, date).opportunities.map((o) => o.id)).toEqual(["tal_smiley"]);
  old.role = "lead";
  sample.projects.find((p) => p.id === old.projectId)!.status = "active";
  expect(runEngine(query, sample, date).opportunities.map((o) => o.id)).toEqual(["tal_smiley"]);
});

it("does not turn a broad collaboration or a technical credit into a vocal performance", () => {
  const schema = interpretedSchema(data, "Pentru Feli, propune oameni cu care a lucrat deja.");
  const answer = schema.parse({ ...anchor, collaboration: "worked_before" });
  expect(answer.query.condition).toBeNull();
  expect(answer.query.collaboration).toBe("worked_before");
  const history = { ...music, roles: ["producer"] };
  expect(interpretedSchema(data, "Cine a produs o piesă pentru Feli?").parse({ intent: "facts", condition: { history } })
    .query.condition).toEqual({ history });
});

const lead = { history: { types: ["song"], roles: ["lead"], from: "2025-01-01", to: "2025-12-31" } };
const singer = { field: "talentTypes", value: "singer" };

it.each([
  ["Cine apare ca artist principal pe o piesă din 2025?", { condition: { and: [lead, singer] } }],
  ["Who was credited as lead artist on a song in 2025?", { condition: lead, talentTypes: ["singer"] }],
] as const)("uses the credited Role regardless of profile for %s", (text, fields) => {
  const { query } = interpretedSchema(data, text).parse({ intent: "facts", ...fields });
  expect(query.condition).toEqual(lead);
  expect(query.talentTypes).toEqual([]);
  const facts = runEngine(query, data, date).facts!;
  expect(facts.map(f => f.talentId).sort()).toEqual(["tal_david_ciente", "tal_inna", "tal_petre_stefan"]);
  expect(facts.find(f => f.talentId === "tal_david_ciente")?.credits).toMatchObject([{ projectId: "prj_hai_o_hai", role: "lead" }]);
});

it("keeps explicit singer requests and independent alternatives", () => {
  const fields = { intent: "facts", condition: { and: [lead, singer] } };
  const question = "Who is a singer and was credited as lead artist on a song in 2025?";
  expect(interpretedSchema(data, question).parse(fields).query.condition).toEqual(fields.condition);
  const or = { or: [lead, singer] };
  expect(interpretedSchema(data, "Who was a lead artist or singer?").parse({ ...fields, condition: or }).query.condition).toEqual(or);
});

it("does not include a film director solely because the question asks who appeared", () => {
  const { query } = interpretedSchema(data, "Who appeared in films?").parse({ intent: "facts", condition: { history: { types: ["film"] } } });
  expect(query.condition).toEqual({ history: { types: ["film"], roles: ["lead", "featured", "guest"] } });
  expect(runEngine(query, data, date).facts!.every((r) => r.credits.every((c) => c.role !== "director" && c.role !== "producer"))).toBe(true);
});

it.each([
  "For Feli, find artists with two songs already released.",
  "Pentru Feli, caută artiști cu două piese deja lansate.",
  "Pentru Feli, propune interpreți cu cel puțin 2 melodii lansate.",
])("requires singers but no shared credit for %s", question => {
  const history = { ...music, min: 2, withRoles: ["lead", "featured"] };
  const { query } = interpretedSchema(data, question).parse({ ...anchor, collaboration: "worked_before", condition: { history } });
  expect(query).toMatchObject({ ...anchor, talentTypes: ["singer"], collaboration: "any" });
  expect(query.condition).toEqual({ history: { types: ["song", "music_video"], roles: ["lead", "featured"], min: 2, status: "finished" } });
  const cards = runEngine(query, data, date).opportunities;
  expect(cards).toHaveLength(10);
  expect(cards.every(c => data.talents.some(t => t.id === c.id && t.type === "singer"))).toBe(true);
});

it("retains explicit shared releases and featured billing", () => {
  const history = { ...music, min: 2, roles: ["featured"], withRoles: ["lead"] };
  const text = "For Feli, find artists with two songs already released with Feli as lead.";
  expect(interpretedSchema(data, text).parse({ ...anchor, condition: { history } }).query.condition).toEqual({ history });
});

it("does not turn a negated performance into a required collaboration", () => {
  const condition = { not: { history: { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"] } } };
  const question = "Cine nu a cântat o piesă împreună cu Feli?";
  const { query } = interpretedSchema(data, question).parse({ intent: "facts", condition });
  expect(query.condition).toEqual(condition);
});

it("keeps a second music Role on its own credit", () => {
  const performance = { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"], status: "finished" };
  const condition = { and: [{ history: performance }, { history: { ...music, roles: ["producer"] } }] };
  const text = "Suggest artists who sang a song with Feli and produced another song with Feli.";
  expect(interpretedSchema(data, text).parse({ ...anchor, condition }).query.condition).toEqual(condition);
});

it("keeps an explicit alternative and a separate history restriction intact", () => {
  const vocal = { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"], status: "finished" };
  const condition = { or: [{ history: vocal }, { history: { types: ["film"] } }] };
  const schema = interpretedSchema(data, "Suggest artists who sang a song with Feli or worked on a film.");
  expect(schema.parse({ ...anchor, condition }).query.condition).toEqual(condition);
});

it.each([joint, "Suggest artists who sang a song with Feli.", "For Feli, suggest artists who have performed a song with Feli, excluding mere production credits."])(
  "checks the vocal credits even when the model also requires a singer profile in %s", text => {
    const { query } = interpretedSchema(data, text).parse({ ...anchor, talentTypes: ["singer"],
      collaboration: "worked_before", condition: { history: music } });
    expect(query.condition).toEqual({ history: { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"], status: "finished" } });
    expect(query.collaboration).toBe("any");
    expect(query.talentTypes).toEqual([]);
    expect(runEngine(query, data, date).opportunities.map(o => o.id).sort()).toEqual(["tal_smiley", "tal_speak"]);
  },
);

it("preserves an explicit singer profile and the identity of a different historical partner", () => {
  const { query } = interpretedSchema(data, "For Feli, suggest singers who performed a song with Smiley.").parse({
    ...anchor, talentTypes: ["singer"], condition: { history: { ...music, withTalentId: "tal_smiley" } },
  });
  expect(query).toMatchObject({ ...anchor, talentTypes: ["singer"], condition: { history: {
    withTalentId: "tal_smiley", roles: ["lead", "featured"], withRoles: ["lead", "featured"],
  } } });
});
