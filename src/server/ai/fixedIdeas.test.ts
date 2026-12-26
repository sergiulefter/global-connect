import { expect, it } from "vitest";
import { answerQuery, readQuery } from "../../app/api/opportunities/answer";
import { answerSchema, pitchBodySchema } from "../../shared/api";
import { fillQueryDefaults } from "../../shared/query";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { pitch } from "./pitch";
import { fixedCastProblems } from "./pitchChecks";
import { cardOf, data, TODAY } from "./pitchCards";

const pair = { resultType: "ideas" as const, anchorType: "talent" as const, anchorId: "tal_the_motans", additionalTalentIds: ["tal_delia"] };
const store = { data, dataVersion: 1 };

it("accepts a trio through the API with no explicit size and returns only the named group", () => {
  const request = readQuery({ query: { ...pair, anchorId: "tal_albert_nbn", additionalTalentIds: ["tal_theo_zeciu", "tal_iraffael"] } });
  if (!request.ok) throw Error(request.message);
  const answer = answerQuery(request.value, store, TODAY);
  if (!answer.ok) throw Error(answer.message);
  const result = answerSchema.parse(answer.value);
  expect(result.query.groupSize).toBe(3);
  expect(result.opportunities.map((o) => o.id)).toEqual(["tal_albert_nbn+tal_iraffael+tal_theo_zeciu"]);
  expect(result.ideaFormats?.[0].supporters).toHaveLength(3);
});

it.each(["Vreau un duet de 30 de secunde pentru The Motans și Delia. Fără public, fără vot.",
  "Give me a 30-second duet for The Motans and Delia. No audience, no voting."])("keeps the fixed cast and brief for %s", async (text) => {
  const model = fakeModel(pair, { mode: "refine", resultType: "ideas", projectType: "music_video" },
    { mode: "new", anchorType: "talent", anchorId: "tal_inna", resultType: "ideas" });
  const result = await interpret(text, data, TODAY, model.callModel);
  const requirements = [
    { kind: "duration", amount: 30, unit: "seconds", limit: "exact" },
    { kind: "feature", name: "audience", exclude: true }, { kind: "feature", name: "voting", exclude: true },
  ];
  expect(result.query).toMatchObject({ ...pair, projectType: "song", ideaConstraints: requirements });
  const next = await interpret("Make it a music video", data, TODAY, model.callModel, undefined, result.query);
  expect(next.query).toMatchObject({ ...pair, projectType: "music_video", ideaConstraints: requirements });
  const fresh = await interpret("New project idea for INNA", data, TODAY, model.callModel, undefined, next.query);
  expect(fresh.query.additionalTalentIds).toEqual([]);
  expect(fresh.query.ideaConstraints).toBeUndefined();
});

it("distinguishes known creative directions from unverifiable criteria", async () => {
  const model = fakeModel({ ...pair, projectType: "music_video", unverified: ["in one take without singing", "huge following"] });
  const { query } = await interpret("Music video for The Motans and Delia in one take without singing, huge following", data, TODAY, model.callModel);
  expect(query.unverified).toEqual(["huge following"]);
  expect(query.ideaConstraints).toEqual([{ kind: "feature", name: "oneTake", exclude: false }, { kind: "feature", name: "singing", exclude: true }]);
});

it("declines missing, invented, unknown or dropped participants", async () => {
  const model = fakeModel(pair, pair, { ...pair, unknownNames: ["Xyzzy"] }, { mode: "refine", additionalTalentIds: [] });
  for (const text of ["A new project idea for The Motans and Delia and INNA", "A new project idea for The Motans",
    "A new project idea for The Motans and Delia and Xyzzy", "Make it a song"]) {
    const current = text.startsWith("Make") ? fillQueryDefaults(pair) : undefined;
    const result = await interpret(text, data, TODAY, model.callModel, undefined, current);
    expect(result.warnings[0]?.code).toBe("out_of_scope");
  }
});

it("honours a non-musical request, including in the draft", async () => {
  const { query } = await interpret("What could The Motans and Delia create together outside music?", data, TODAY, fakeModel(pair).callModel);
  expect(query.nonMusic).toBe(true);
  const body = cardOf(query, 0, "en");
  const good = { title: "Postcards", text: "On YouTube, The Motans picks a city from a postcard. Delia must find the street shown on it." };
  const model = fakeModel({ ...good, text: "The Motans sings a song on YouTube. Delia answers." }, good);
  expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(good);
  expect(model.sent[1].user).toContain("non-musical");
});

it("checks names and the initial requirements on first draft, cache hits and revisions", async () => {
  const body = pitchBodySchema.parse(cardOf({ ...pair, projectType: "song",
    ideaConstraints: [{ kind: "duration", unit: "seconds", limit: "exact", amount: 30 }] }, 0, "en"));
  const good = { title: "Missed call", text: "In a 30-second song on YouTube, The Motans records a voicemail. Delia sings a reply." };
  const model = fakeModel({ ...good, text: "The Motans sends a recording on YouTube. A singer answers." }, good,
    { ...good, text: "Delia opens the song on YouTube. The Motans replies." },
    { ...good, text: good.text.replace("sings a reply", "sings his voicemail backwards") });
  for (const cached of [false, true]) {
    expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: good, cached, constraints: body.query.ideaConstraints });
  }
  expect(model.sent[1].user).toContain("Give Delia a distinct action");
  const revised = await pitch({ ...body, revise: { idea: good, request: "Bolder" } }, store, TODAY, model.callModel);
  expect(revised.constraints).toEqual(body.query.ideaConstraints);
  expect(model.sent).toHaveLength(4);
  body.opportunity.members.pop();
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "invalid_request" });
});

it("starts another idea from the original TikTok brief and clears subsequent edits", async () => {
  const body = pitchBodySchema.parse(cardOf({ ...pair, projectType: "music_video",
    ideaConstraints: [{ kind: "platform", name: "TikTok", exclude: false }] }, 0, "en"));
  const idea = { title: "Reflection", text: "Delia dances on YouTube. The Motans mirrors her movements." };
  const draft = { title: "Postcard", text: "In a TikTok video, Delia draws a map. The Motans turns it into a portrait." };
  const model = fakeModel(draft);
  const revise = { idea, request: "Another idea", constraints: [
    { kind: "platform", name: "YouTube", exclude: false }, { kind: "note", text: "Make it funnier" },
    { kind: "feature", name: "dialogue", exclude: true }, { kind: "note", text: "Red scarf" },
  ] } as const;
  const result = await pitch(pitchBodySchema.parse({ ...body, revise }), store, TODAY, model.callModel);
  expect(result.constraints).toEqual(body.query.ideaConstraints);
  expect(model.sent[0].user).toContain("Platforms the idea may name: TikTok");
  expect(model.sent[0].user).not.toMatch(/Make it funnier|Omit dialogue|Red scarf/);
});

it("checks each name independently when one stage name contains another", () => {
  const members = [{ name: "Andra" }, { name: "Andra Gogan" }];
  const draft = { title: "Test", text: "Andra Gogan performs on YouTube. Andra Gogan takes a bow." };
  expect(fixedCastProblems(draft, members)).toHaveLength(1);
  expect(fixedCastProblems({ ...draft, text: draft.text + " Andra replies." }, members)).toEqual([]);
});

it("does not accept a partner ranking or a repeated name for an explicit duet", async () => {
  const subject = { anchorType: "talent", anchorId: "tal_delia" };
  const model = fakeModel(subject, ...Array(2).fill({ ...subject, additionalTalentIds: ["tal_delia"], resultType: "ideas" }));
  for (const text of ["Propune-mi o piesă cu Delia și INNA.", "Give me a duet for Delia and Delia."]) {
    const reply = await interpret(text, data, TODAY, model.callModel);
    expect(reply.warnings[0]?.code).toBe("out_of_scope");
  }
});

it("keeps distribution separate from the performers' platform filters", async () => {
  const model = fakeModel({ ...pair, projectType: "song", platforms: ["tiktok"] });
  const result = await interpret("Give me a duet for The Motans and Delia on TikTok", data, TODAY, model.callModel);
  expect(result.query.platforms).toEqual([]);
  expect(result.query.ideaConstraints).toEqual([{ kind: "platform", name: "TikTok", exclude: false }]);
});
