import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const anchor = { anchorType: "talent", anchorId: "tal_feli" };
const music = { types: ["song", "music_video"], withTalentId: anchor.anchorId };
const joint = "Recomandă artiști care au cântat o piesă împreună cu Feli.";

it.each([joint, "Suggest artists who have performed a song with Feli."])("requires both singers on the same finished credit for %s", (text) => {
  const { query } = interpretedSchema(data, text).parse({ ...anchor, collaboration: "worked_before",
    condition: { history: { ...music, min: 1, roles: ["lead", "featured"] } } });
  expect(query.collaboration).toBe("any");
  expect(query.condition).toEqual({ history: { ...music, status: "finished",
    roles: ["lead", "featured"], withRoles: ["lead", "featured"] } });

  const sample = structuredClone(data);
  const old = sample.projectTalents.find((c) => c.talentId === anchor.anchorId && c.projectId === "prj_feli_gelozia")!;
  old.role = "producer";
  expect(runEngine(query, sample, date).opportunities.map((o) => o.id)).toEqual(["tal_smiley"]);
  old.role = "lead";
  sample.projects.find((p) => p.id === old.projectId)!.status = "active";
  expect(runEngine(query, sample, date).opportunities.map((o) => o.id)).toEqual(["tal_smiley"]);
});

it("retains a narrower billing requirement, count and period", () => {
  const text = "Find singers who performed at least two songs as featured artists with Feli after 2014.";
  const history = { types: ["song"], roles: ["featured"], withTalentId: anchor.anchorId, min: 2, from: "2015-01-01" };
  const { query } = interpretedSchema(data, text).parse({ ...anchor, condition: { history } });
  expect(query.condition).toEqual({ history: { ...history, status: "finished", withRoles: ["lead", "featured"] } });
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

it.each(["Ce interpreți au cel puțin trei credite muzicale?", "Which singers have at least three music credits?"])(
  "counts completed music credits without excluding crew for %s", (question) => {
    const history = { types: ["song", "music_video"], min: 3 };
    const { query } = interpretedSchema(data, question).parse({ intent: "facts", condition: { history } });
    expect(query.condition).toEqual({ history: { ...history, status: "finished" } });
  });

it("does not include a film director solely because the question asks who appeared", () => {
  const { query } = interpretedSchema(data, "Who appeared in films?").parse({ intent: "facts", condition: { history: { types: ["film"] } } });
  expect(query.condition).toEqual({ history: { types: ["film"], roles: ["lead", "featured", "guest"] } });
  expect(runEngine(query, data, date).facts!.every((r) => r.credits.every((c) => c.role !== "director" && c.role !== "producer"))).toBe(true);
});

it("retries an invented series filter but allows an independent one explicitly requested", async () => {
  const reality = { intent: "facts", skillIds: ["skl_reality_race"], platforms: ["tiktok"] };
  const extra = { ...reality, condition: { history: { types: ["video_series"], min: 1 } } };
  const model = fakeModel(extra, reality);
  const answer = await interpret("Cine are TikTok și a fost într-un concurs reality de aventură?", data, date, model.callModel);
  expect(model.sent[1].user).toContain("video_series");
  expect(answer.query.condition).toBeNull();
  expect(answer.query.platforms).toEqual(["tiktok"]);
  expect(interpretedSchema(data, "Cine a fost într-un concurs reality de aventură și într-o serie video?").parse(extra).query.condition)
    .toEqual(extra.condition);
});

it("rejects a recommendation that retained only general collaboration or allowed crew on either side", () => {
  const schema = interpretedSchema(data, joint);
  expect(schema.safeParse({ ...anchor, collaboration: "worked_before" }).success).toBe(false);
  for (const key of ["roles", "withRoles"]) {
    expect(schema.safeParse({ ...anchor, condition: { history: { ...music, [key]: ["lead", "producer"] } } }).success).toBe(false);
  }
});

it("keeps the minimum count on a date refinement of the same collaboration", () => {
  const previous = interpretedSchema(data, "Cu cine a cântat Feli pe cel puțin două piese?").parse({
    intent: "facts", condition: { history: { ...music, min: 2 } },
  }).query;
  const { query } = interpretedSchema(data, "Dintre ei, cu cine a cântat după 2020?", previous).parse({
    mode: "refine", condition: { history: { ...music, min: 1, from: "2021-01-01" } },
  });
  expect(query.condition).toMatchObject({ history: { min: 2, from: "2021-01-01", withRoles: ["lead","featured"] } });
});

it("distinguishes the suggested partner from the past collaborator", () => {
  const question = "For Feli, suggest artists who performed a song with Smiley.";
  const schema = interpretedSchema(data, question);
  expect(schema.safeParse({ ...anchor, condition: { history: music } }).success).toBe(false);
  const { query } = schema.parse({ ...anchor, condition: { history: { types: ["song"] } } });
  expect(query.anchorId).toBe("tal_feli");
  expect(query.condition).toMatchObject({ history: { withTalentId: "tal_smiley" } });
});

it("does not assume the anchor performed on each of the requested songs", () => {
  const history = { types: ["song"], min: 2 };
  const question = "For Feli, find artists with two songs already released.";
  const { query } = interpretedSchema(data, question).parse({ ...anchor, condition: { history } });
  expect(query.condition).toEqual({ history });
});

it("does not turn a negated performance into a required collaboration", () => {
  const condition = { not: { history: { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"] } } };
  const question = "Cine nu a cântat o piesă împreună cu Feli?";
  const { query } = interpretedSchema(data, question).parse({ intent: "facts", condition });
  expect(query.condition).toEqual(condition);
});
