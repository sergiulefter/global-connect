import { beforeEach, expect, it } from "vitest";
import { fakeModel } from "./fakeModel";
import { clearPitchCache, pitch } from "./pitch";
import { cardOf, data, TODAY } from "./pitchCards";
import { pitchFacts } from "./pitchFacts";
import { videoRevisionProblem } from "./pitchVideo";

const store = { data, dataVersion: 1 };
const trio = cardOf({ resultType: "ideas", anchorType: "talent", anchorId: "tal_iraffael",
  additionalTalentIds: ["tal_theo_zeciu", "tal_albert_nbn"] });
const game = { title: "Cine vorbește?",
  text: "Pe YouTube, Albert NBN îi dictează prin cască lui Theo Zeciu ce să spună. iRaffael îl prinde când Theo repetă și indicațiile." };
const other = { title: "Pe locul trei",
  text: "Pe YouTube, Albert NBN îi provoacă pe Theo Zeciu și iRaffael la o cursă. Toți vor ultimul loc și frânează la sosire." };
beforeEach(clearPitchCache);

it("uses direct credits for the roles while keeping the old setting out of the new series", async () => {
  const snapshot = structuredClone(trio);
  const model = fakeModel(game);
  for (const cached of [false, true]) {
    expect(await pitch(trio, store, TODAY, model.callModel)).toMatchObject({ cached, pitch: game });
  }
  expect(trio).toEqual(snapshot);
  expect(trio.opportunity.connectionPaths.some(p => p.projectIds.includes("prj_theo_zeciu_casa_bantuita"))).toBe(true);
  expect(model.sent).toHaveLength(1);
  const brief = model.sent[0].user;
  expect(brief).toContain("Albert NBN + Theo Zeciu");
  expect(brief).toContain("iRaffael + Theo Zeciu");
  expect(brief).not.toContain("Albert NBN + iRaffael");
  expect(brief).not.toMatch(/b[âa]ntuit|Buzz House|iRaphahell|selected projects|audience segments/i);
  expect(brief).toContain("Platforms the idea may name: YouTube");
  expect(brief).toContain("Theo Zeciu repetă tot ce îi dictează Albert NBN");
});

it("selects roles from credits and skills independently of the order of the brief", () => {
  const reordered = cardOf({ ...trio.query, anchorId: "tal_albert_nbn", additionalTalentIds: ["tal_iraffael", "tal_theo_zeciu"] });
  expect(pitchFacts(reordered, data, TODAY)).toBe(pitchFacts(trio, data, TODAY));
  const otherGuest = cardOf({ ...trio.query, additionalTalentIds: ["tal_theo_zeciu", "tal_smiley"], projectType: "video_series" });
  expect(pitchFacts(otherGuest, data, TODAY)).not.toContain("Albert NBN");
});

it("retries a reworded game on another idea but keeps the premise on a platform edit", async () => {
  const alternate = { title: "Ajutor din umbră",
    text: "Theo Zeciu joacă online cu iRaffael pe YouTube. Pe ascuns, Albert NBN îi șoptește răspunsurile în căști." };
  const model = fakeModel(alternate, other, { ...alternate, text: alternate.text.replace("YouTube", "TikTok") });
  const edit = (request: string) => pitch({ ...trio, revise: { idea: game, request } }, store, TODAY, model.callModel);
  expect((await edit("Altă idee")).pitch).toEqual(other);
  expect(model.sent[1].user).toContain("Change the game itself");
  expect((await edit("Pe TikTok")).pitch.text).toContain("TikTok");
  expect(model.sent[2].user).toContain("Keep the exact premise");
  expect(model.sent).toHaveLength(3);
});

it("honors dialogue exclusions and explicit directions ahead of suggested games", async () => {
  const query = { ...trio.query, ideaConstraints: [{ kind: "feature", name: "dialogue", exclude: true }] } as const;
  const model = fakeModel(other);
  await pitch({ ...trio, query: { ...query, ideaConstraints: [...query.ideaConstraints] } }, store, TODAY, model.callModel);
  expect(model.sent[0].user).not.toContain("îi dictează");
  expect(model.sent[0].user).toContain("Omit dialogue");
});

it("recognizes the same action across languages without treating the same cast as a duplicate", () => {
  const alt = { idea: game, request: "Altă idee" };
  expect(videoRevisionProblem({ title: "Help", text: "A helper whispers the lines through an earpiece." }, alt)).toBeTruthy();
  expect(videoRevisionProblem({ title: "Race", text: "They all want to finish last in a race." }, { ...alt, idea: other })).toBeTruthy();
  expect(videoRevisionProblem(other, alt)).toBeUndefined();
  expect(videoRevisionProblem(other, { ...alt, request: "Mai amuzant" })).toContain("original game");
  expect(videoRevisionProblem(other, { ...alt, request: "Pe TikTok, 30 de secunde" })).toContain("original game");
  expect(videoRevisionProblem(other, { ...alt, request: "Change to a race" })).toBeUndefined();
});

it("keeps historical titles available for musical briefs", () => {
  const song = cardOf({ resultType: "ideas", anchorType: "talent", anchorId: "tal_albert_nbn",
    additionalTalentIds: ["tal_petre_stefan"], projectType: "song" });
  expect(pitchFacts(song, data, TODAY)).toContain("ROCKSTAR");
});

it("detects the same obstacle course even when the location and ending have been paraphrased", () => {
  const idea = { title: "Provocarea", text: "Într-o casă bântuită, un invitat parcurge un traseu cu obstacole." };
  const draft = { title: "The set", text: "An abandoned warehouse becomes an obstacle course with a new soundtrack." };
  expect(videoRevisionProblem(draft, { idea, request: "Another idea" })).toContain("Change the game");
});

it.each(["Direct credits between these participants: none.", "Theo îl aude printr-un căști.", "Albert NBN rămâne serioz.",
  "Theo îi dă vina lui Albert.", "Theo tratează situația seriozios."])(
  "keeps leaked instructions or broken Romanian out of cached drafts (%s)", async line => {
    const model = fakeModel({ ...game, text: game.text + " " + line }, game);
    const answer = await pitch(trio, store, TODAY, model.callModel);
    expect(answer.pitch).toEqual(game);
    expect(model.sent).toHaveLength(2);
    expect((await pitch(trio, store, TODAY, model.callModel)).cached).toBe(true);
  });

it("can rotate the starting point on a new day without changing the lineup", () => {
  const briefs = ["2026-12-22", "2026-12-23"].map(date => pitchFacts(trio, data, date));
  expect(briefs[0]).toContain("în cască");
  expect(briefs[1]).toContain("preia tastatura");
  expect(briefs[1]).not.toContain("în cască");
});

it("prevents a tone edit from turning an excuse into a rap performance", () => {
  const idea = { title: "Liftul", text: "Scuza pentru întârziere e că s-a blocat liftul." };
  const draft = { title: "Liftul", text: "Albert NBN spune replici de rap pe ritm de alarmă." };
  expect(videoRevisionProblem(draft, { idea, request: "Mai amuzant" })).toContain("Do not add");
  expect(videoRevisionProblem(draft, { idea, request: "Adaugă o strofă rap" })).toBeUndefined();
  expect(videoRevisionProblem(draft, { idea: draft, request: "Shorter" })).toBeUndefined();
});
