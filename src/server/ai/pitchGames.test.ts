import { expect, it } from "vitest";
import { cardOf, data } from "./pitchCards";
import { pitchFacts } from "./pitchFacts";
import { castScene, sceneOf } from "./pitchGames";
import { pairs } from "./pitchPairScenes";
import { trios } from "./pitchTrioScenes";
import { videoRevisionProblem } from "./pitchVideo";

function video(first: string, ...rest: string[]) {
  return cardOf({ anchorId: "tal_" + first, additionalTalentIds: rest.map(id => "tal_" + id),
    anchorType: "talent", resultType: "ideas", projectType: "video_series" });
}

it.each(["2026-12-26", "2026-12-27"])("distinguishes overlapping casts on %s by interaction, ignoring titles and names", date => {
  const casts = [
    video("theo_zeciu", "albert_nbn"), video("selly", "albert_nbn"),
    video("iraffael", "albert_nbn"), video("iraffael", "theo_zeciu"), video("dracea", "micutzu"),
  ];
  const scenes = casts.map(body => {
    const facts = pitchFacts(body, data, date);
    expect(facts).not.toMatch(/pizza|reclamație|cățel/);
    // Exclude metadata, which lists all the Skills a cast could use.
    const scene = sceneOf(facts.split("\n").at(-3)!);
    expect(scene).toBeDefined();
    return scene;
  });
  expect(new Set(scenes).size).toBe(casts.length);
  expect(pitchFacts(casts[0], data, date)).toContain("personajul sare doar când Albert NBN");
  expect(pitchFacts(casts[0], data, date)).not.toContain("în rimă");
  expect(pitchFacts(casts[1], data, date)).toContain("Selly inventează întrebarea");
});

it("uses separate Skills even when the first member could fill either part", () => {
  const members = [{ id: "a", name: "Alex" }, { id: "b", name: "Sam" }];
  const skill = (id: string, skill: string) => skill === "skl_acting" || (id === "b" && skill === "skl_interviewing");
  const scene = castScene(members, skill, "en", 99, false);
  expect(scene).toContain("Alex reads a random answer");
  expect(scene).toContain("Sam invent the question");
  expect(castScene(members, skill, "en", 99, false, scene)).not.toContain("reads a random answer");
  expect(castScene(members, (id, s) => id === "b" && skill(id, s), "en", 99, false))
    .not.toContain("reads a random answer");
});

it("does not suggest a musical game for a non-musical request", () => {
  const body = video("smiley", "inna");
  const date = "2026-12-27";
  expect(pitchFacts(body, data, date)).toContain("ritm din sunetul");
  const nonMusic = video("smiley", "inna");
  nonMusic.query.nonMusic = true;
  expect(pitchFacts(nonMusic, data, date)).not.toMatch(/ritm din sunetul|scrie primul vers/);
});

it("identifies a repeated interaction across languages while allowing unrelated video game ideas", () => {
  const idea = { title: "Comenzile", text: "Albert dă indicații în rimă, iar Theo încearcă să treacă de nivel." };
  const draft = { title: "Don't stop", text: "Theo plays the game while Albert gives rhyming orders." };
  expect(videoRevisionProblem(draft, { idea, request: "Another idea" })).toContain("Change the game");
  expect(videoRevisionProblem(draft, { idea, request: "On TikTok" })).toBeUndefined();
  expect(videoRevisionProblem({ ...draft, text: "A ghost car repeats a racing mistake." },
    { idea, request: "Another idea" })).toBeUndefined();
});

it("gives all members a part without inventing a specialist Skill on sparse profiles", () => {
  const members = ["Alex", "Sam", "Pat"].map(name => ({ id: name, name }));
  const brief = castScene(members, () => false, "ro", 37, true);
  expect(brief).toContain("cutie");
  for (const { name } of members) expect(brief).toContain(name);
  expect(castScene(members, () => false, "ro", 37, true)).toEqual(brief);
  expect(castScene(members, () => false, "ro", 37, true, brief)).not.toContain("cutie");
});

it("keeps every specialist scene grounded in the catalogue and recognizable for edits", () => {
  for (const scene of [...pairs, ...trios]) {
    for (const skill of scene.parts) {
      if (skill) expect(data.skills.some(s => s.id === "skl_" + skill), skill).toBe(true);
    }
    for (const variant of scene.details) for (const language of ["ro", "en"] as const) {
      const detail = variant[language === "ro" ? 0 : 1];
      const brief = scene[language](detail, "Alex", "Sam", "Pat");
      for (const name of ["Alex", "Sam", "Pat"].slice(0, scene.parts.length)) expect(brief).toContain(name);
      expect.soft(sceneOf(brief), brief).toBe(scene);
    }
  }
});

it("lets new directions on Another idea override the suggested speaking parts", () => {
  const body = video("selly", "albert_nbn");
  const idea = { title: "Test", text: "Albert NBN și Selly filmează o scenă pe YouTube. Se aud aplauze." };
  const brief = pitchFacts({ ...body, revise: { idea, request: "Altă idee fără dialog" } }, data, "2026-12-27");
  expect(brief).not.toContain("Interviu pe dos");
  expect(brief).toContain("NEW CONCEPT");
});

it.each(["ro", "en"] as const)("rotates all four fallback scenes and avoids the preceding one in %s", language => {
  const members = ["Alex", "Sam"].map(name => ({ id: name, name }));
  const seen = new Set();
  for (const seed of [0, 256, 512, 768]) {
    const brief = castScene(members, () => false, language, seed, true);
    const previous = sceneOf(brief);
    expect(previous).toBeDefined();
    seen.add(previous);
    expect(sceneOf(castScene(members, () => false, language, seed, true, brief))).not.toBe(previous);
  }
  expect(seen.size).toBe(4);
});

it("catches repeated rhyming commands even when a draft omits the game", () => {
  const idea = { title: "Stop", text: "Albert gives rhyming commands. Theo knocks over the tripod." };
  const draft = { title: "In time", text: "Every instruction rhymes. Theo falls behind." };
  expect(videoRevisionProblem(draft, { idea, request: "Another idea" })).toContain("Change the game");
});

it("uses the partner's Skills too when the lead has no specialist pairing", () => {
  const members = [{ id: "a", name: "Alex" }, { id: "b", name: "Sam" }];
  const scene = (partnerSkill: string) => castScene(members, (id, skill) =>
    skill === (id === "a" ? "skl_stage_presence" : partnerSkill), "en", 0, true);
  expect(scene("skl_interviewing")).toContain("Sam interrupts to interview");
  expect(scene("skl_hosting")).toContain("Sam starts a mock auction");
  expect(scene("skl_acting")).toContain("Sam plays a statue");
});

it("gives a third participant control of the interruption instead of reusing the pair's statue scene", () => {
  const members = ["Alex", "Sam", "Pat"].map(name => ({ id: name, name }));
  const skills = (id: string, skill: string) => skill === (id === "Alex" ? "skl_stage_presence" : "skl_acting");
  const scene = castScene(members, skills, "en", 0, true);
  expect(scene).toContain("Pat secretly raises");
  expect(scene).toContain("Sam copies");
  expect(sceneOf(scene)).toBe("mirror");
  expect(sceneOf(castScene(members, skills, "en", 0, true, scene))).not.toBe("mirror");
});

it("can use three writers in a non-musical scene without assigning a background performance", () => {
  const members = ["Alex", "Sam", "Pat"].map(name => ({ id: name, name }));
  const brief = castScene(members, (_, skill) => skill === "skl_songwriting", "en", 0, true);
  expect(brief).toContain("Sam sees just the last sentence");
  expect(brief).toContain("Pat secretly picks the addressee");
  expect(brief).not.toMatch(/\b(?:sings?|singing|songs?|slogan)\b/i);
});
