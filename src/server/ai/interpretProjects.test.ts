import { expect, it } from "vitest";
import { answerQuery, readQuery } from "../../app/api/opportunities/answer";
import { answerSchema, pitchBodySchema } from "../../shared/api";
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
    expect(data.projectTalents.some((r) => r.projectId === o.id && r.talentId === placement.anchorId)).toBe(false);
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
