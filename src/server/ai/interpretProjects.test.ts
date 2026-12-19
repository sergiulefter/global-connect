import { expect, it } from "vitest";
import { answerQuery, readQuery } from "../../app/api/opportunities/answer";
import { answerSchema, pitchBodySchema } from "../../shared/api";
import { projectPlacement } from "../../shared/query";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";
import { pitch } from "./pitch";
import { ideaPlatformNames } from "./pitchPlatforms";
import { cardOf, data, TODAY } from "./pitchCards";

const placement = { resultType: "projects", anchorType: "talent", anchorId: "tal_alex_velea" } as const;
const store = { data, dataVersion: 1 };

it("interprets placement for a Talent, preserves it on refinement and resets for a new question", async () => {
  const model = fakeModel(placement, { mode: "refine", projectType: "video_series" },
    { mode: "new", anchorType: "talent", anchorId: "tal_antonia" });
  const first = await interpret("În ce proiect îl putem pune pe Alex Velea?", data, TODAY, model.callModel);
  expect(first.query).toMatchObject({ ...placement, goal: "similar_audience" });
  const second = await interpret("Only video series", data, TODAY, model.callModel, undefined, first.query);
  expect(second.query).toMatchObject({ ...placement, projectType: "video_series" });
  const third = await interpret("Who fits Antonia?", data, TODAY, model.callModel, undefined, second.query);
  expect(third.query).toMatchObject({ resultType: "people", goal: "balanced", projectType: null });
});

it("does not use a stand-in for an unknown Talent", () => {
  const parsed = interpretedSchema(data, "Which projects suit Xyz?")
    .parse({ resultType: "projects", unknownNames: ["Xyz"], anchorType: "genre", anchorId: "gen_pop" });
  expect(parsed.outOfScope).toBe(true);
});

it("returns Open Projects with distinct ids for one fixed Talent through the API", () => {
  const read = readQuery({ query: placement });
  if (!read.ok) throw Error(read.message);
  const answer = answerQuery(read.value, store, TODAY);
  if (!answer.ok) throw Error(answer.message);
  const { opportunities } = answerSchema.parse(answer.value);
  expect(new Set(opportunities.map((o) => o.id)).size).toBe(10);
  for (const o of opportunities) {
    expect(o.project?.id).toBe(o.id);
    expect(o.members.map((m) => m.id)).toEqual([placement.anchorId]);
    const project = data.projects.find((p) => p.id === o.id)!;
    const returning = project.type === "video_series" && project.returningGuests;
    expect(data.projectTalents.some((r) => r.projectId === o.id && r.talentId === placement.anchorId && (!returning || r.role !== "guest"))).toBe(false);
  }
});

it("builds Pitch for the selected Project only after checking the exact Engine card", async () => {
  const body = pitchBodySchema.parse(cardOf(placement));
  const platform = ideaPlatformNames(body, data)[0];
  const model = fakeModel({ title: "Episod", text: `Alex Velea cântă pe ${platform}. Publicul alege finalul.` });
  await expect(pitch(body, store, TODAY, model.callModel)).resolves.toMatchObject({ cached: false });
  expect(model.sent[0].user).toContain('Anchor: project "' + body.opportunity.project!.title + '"');
  body.opportunity.project!.title = "Something else";
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "invalid_request" });
});

it("Pitch gets the Engine format and group for a new concept, never a catalogue placement", async () => {
  const body = pitchBodySchema.parse(cardOf({ ...placement, resultType: "ideas", anchorId: "tal_micutzu", projectType: "video_series" }));
  const platform = ideaPlatformNames(body, data)[0];
  const model = fakeModel({ title: "Dublaj", text: `Micutzu prezintă un serial pe ${platform}. Publicul alege finalul.` });
  await expect(pitch(body, store, TODAY, model.callModel)).resolves.toMatchObject({ cached: false });
  expect(model.sent[0].user).toContain("NEW CONCEPT ONLY");
  expect(model.sent[0].user).toContain("Planned project type: Serie video");
  expect(model.sent[0].user).not.toContain("Formats that already exist");
  for (const m of body.opportunity.members) expect(model.sent[0].user).toContain(m.name);
  body.opportunity.ideaType = "film";
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "invalid_request" });
});

const trio = { ...placement, anchorId: "tal_albert_nbn", additionalTalentIds: ["tal_theo_zeciu", "tal_iraffael"] };
const question = "in ce proiect s-ar potrivi albert nbn, theo zeciu si iraffael?";

it("keeps a longer stage name distinct from a shorter name inside it", async () => {
  const model = fakeModel({ ...placement, anchorId: "tal_andra_gogan" }, { ...placement, anchorId: "tal_andra" });
  const text = "Where would Andra Gogan fit?";
  expect((await interpret(text, data, TODAY, model.callModel)).query.anchorId).toBe("tal_andra_gogan");
  expect((await interpret(text, data, TODAY, model.callModel)).warnings[0].code).toBe("out_of_scope");
});

it.each([question, "În ce proiect s-ar potrivi Albert NBN, Theo Zeciu și iRaffael?",
  "Which projects could Albert NBN, Theo Zeciu and iRaphahell join?"])(
  "places the exact trio for %s without asking the model to choose them", async (text) => {
    const model = fakeModel();
    const first = await interpret(text, data, TODAY, model.callModel);
    expect(model.sent).toHaveLength(0);
    expect(first.query).toMatchObject(trio);
    const result = answerQuery(first.query, store, TODAY);
    if (!result.ok) throw Error(result.message);
    const { opportunities } = answerSchema.parse(result.value);
    expect(opportunities.length).toBeGreaterThan(0);
    for (const o of opportunities) {
      expect(o.members.map((m) => m.id)).toEqual([trio.anchorId, ...trio.additionalTalentIds].sort());
      expect(o.project?.id).toBe(o.id);
    }
  },
);

it("requires documented places when a bare named trio explicitly asks to join together", async () => {
  const model = fakeModel();
  const first = await interpret("Which projects could Albert NBN, Theo Zeciu and iRaphahell join together?", data, TODAY, model.callModel);
  expect(model.sent).toHaveLength(0);
  expect(first.query).toMatchObject({ ...trio, simultaneous: true });
  const result = answerQuery(first.query, store, TODAY);
  if (!result.ok) throw Error(result.message);
  expect(result.value.opportunities).toEqual([]);
  expect(result.value.capacity).toMatchObject({ kind: "projects", unknown: expect.any(Number) });
});

it("preserves the full group through refinements and removes it on a new subject", async () => {
  const model = fakeModel({ mode: "refine", projectType: "video_series" },
    { mode: "refine", anchorType: "talent", anchorId: "tal_antonia", resultType: "projects" });
  const first = await interpret(question, data, TODAY, model.callModel);
  const next = await interpret("Doar serii video", data, TODAY, model.callModel, undefined, first.query);
  expect(next.query).toMatchObject({ ...trio, projectType: "video_series" });
  const other = await interpret("Where would Antonia fit?", data, TODAY, model.callModel, undefined, next.query);
  expect(other.query).toMatchObject({ anchorId: "tal_antonia", additionalTalentIds: [] });
});

it("accepts a model interpretation with a period and rejects incomplete or invented sets", async () => {
  const complete = { ...trio, periodStart: "2027-01-01", periodEnd: "2027-01-31" };
  const ask = "În ce proiect s-ar potrivi Albert NBN, Theo Zeciu și iRaffael luna viitoare?";
  const model = fakeModel(complete, { ...complete, additionalTalentIds: ["tal_theo_zeciu"] },
    { ...complete, additionalTalentIds: ["tal_iraffael", "tal_inna"] });
  expect((await interpret(ask, data, TODAY, model.callModel)).query).toMatchObject(complete);
  for (let i = 0; i < 2; i++) expect((await interpret(ask, data, TODAY, model.callModel)).warnings[0].code).toBe("out_of_scope");
});

it.each(["Antonia și Necunoscut", "Antonia și INNA și Drăcea și Theo Zeciu", "INNA și INNA"])(
  "never truncates the named set %s", async (names) => {
    const reply = await interpret("În ce proiect s-ar potrivi " + names + "?", data, TODAY, fakeModel().callModel);
    expect(reply.warnings[0].code).toBe("out_of_scope");
  },
);

it("checks duplicate, unknown, excluded and misplaced additional Talent ids at the API boundary", () => {
  for (const patch of [{ additionalTalentIds: [trio.anchorId] }, { additionalTalentIds: ["tal_x", "tal_x"] },
    { additionalTalentIds: ["tal_a", "tal_b", "tal_c"] }, { resultType: "groups" }, { excludeTalentIds: ["tal_iraffael"] }]) {
    expect(readQuery({ query: { ...trio, ...patch } }).ok).toBe(false);
  }
  const read = readQuery({ query: { ...trio, additionalTalentIds: ["tal_absent"] } });
  if (!read.ok) throw Error(read.message);
  expect(answerQuery(read.value, store, TODAY).ok).toBe(false);
});

it("gives Pitch the chosen Project and every fixed member, and rejects a changed group", async () => {
  const body = pitchBodySchema.parse(cardOf(trio));
  const query = projectPlacement(body.query, body.opportunity.id);
  const platform = ideaPlatformNames({ ...body, query }, data)[0];
  const model = fakeModel({ title: "Provocare", text: `Cei trei improvizează împreună pe ${platform}. Publicul votează finalul.` });
  await pitch(body, store, TODAY, model.callModel);
  const text = model.sent[0].user;
  expect(text).toContain("groups (the members would join the Anchor project together)");
  expect(text).toContain('Anchor: project "' + body.opportunity.project!.title + '"');
  for (const m of body.opportunity.members) expect(text.split("Members:")[1].split("Fits roles:")[0]).toContain(m.name);
  body.opportunity.members.pop();
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "invalid_request" });
});
