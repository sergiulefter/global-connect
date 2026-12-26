import { describe, expect, it } from "vitest";
import { buildMeta } from "../app/api/meta/meta";
import { answerQuery, readQuery } from "../app/api/opportunities/answer";
import { testData } from "../engine/testData";
import { loadDataset } from "../server/db/seedFiles";
import type { Answer } from "../shared/api";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { replaceMember, sameResults, selectedQuery, snapshot } from "./conversation-state";
import { followUp, previousRoster, replacementChoices } from "./followUp";

const data = testData({
  talents: [
    { id: "a", skills: ["improv"], roles: ["guest", "comedian"] },
    { id: "b", skills: ["improv"], roles: ["guest", "host"] },
    { id: "c", skills: ["improv"], roles: ["guest", "host"] },
    { id: "d", skills: ["improv"], roles: ["guest", "comedian"] },
    { id: "e", roles: ["host"] },
  ],
  projects: [{ id: "show", status: "active", openRoles: [["host", 1], ["comedian", 1]] }],
  restrictions: [["a", "e"]],
});
const meta = buildMeta({ data, dataVersion: 8, pendingProposalCount: 0 });
function run(input: QueryInput, catalogue = data): Answer {
  const parsed = readQuery({ query: fillQueryDefaults(input) });
  if (!parsed.ok) throw new Error(parsed.message);
  const answer = answerQuery(parsed.value, { data: catalogue, dataVersion: 8 }, "2026-12-18");
  if (!answer.ok) throw new Error(answer.message);
  return answer.value;
}

describe("Conversation", () => {
  const groups = run({ resultType: "groups", roleSlots: ["host", "comedian"] });
  const duo = groups.opportunities.find((o) => o.id === "a+b")!;

  it.each(["Îmi place varianta a doua", "I like the second option", "option 2", "aleg #2"])("uses the displayed card for %s", (text) => {
    expect(followUp(text, groups, null, meta)).toEqual({ kind: "choose", index: 1 });
  });
  it("clarifies missing selections and refuses to discard additional criteria", () => {
    for (const text of ["replace the first", "varianta 12", "keep the second and replace the first"]) {
      expect(followUp(text, groups, null, meta)?.kind).toBe("clarify");
    }
    expect(followUp("replace the first without a campaign", groups, duo, meta)?.kind).toBe("clarify");
    expect(followUp("Who appeared with INNA?", groups, duo, meta)).toBeNull();
    expect(followUp("Compare the first and the second", groups, duo, meta)).toEqual({ kind: "compare", indices: [0,1] });
    expect(followUp("keep the first and replace the second", groups, duo, meta)).toMatchObject({ kind: "replace", id: "a" });
    expect(followUp("Schimbă al doilea", groups, duo, meta)).toMatchObject({ kind: "replace", id: "a" });
    expect(snapshot(groups).order.find(([id]) => id === duo.id)).toEqual([duo.id, "b", "a"]);
  });
  it.each([
    "Schimbă al doilea nume și păstrează restul.",
    "Schimba-l pe al doilea si pastreaza restul",
    "Înlocuiește doar a doua persoană, dar păstreaz-o pe prima.",
    "Replace the second name and keep the rest.",
    "Swap only the second member but keep the first.",
    "Change the second guest, keep everyone else.",
  ])("changes only the second displayed member for %s", text => {
    expect(followUp(text, groups, null, meta)?.kind).toBe("clarify");
    const cmd = followUp(text, groups, duo, meta);
    if (cmd?.kind !== "replace") throw Error("Missing replacement");
    expect(cmd.id).toBe("a");
    const next = run(replaceMember(groups, cmd.card, cmd.id, cmd)!);
    expect(next.opportunities.map(o => o.id)).toEqual(["b+d"]);
  });
  it.each([
    "Schimbă al doilea nume și păstrează al doilea",
    "Replace the second and keep the third",
    "Change the second name and keep the rest except the first",
    "Înlocuiește al doilea nume și evită campaniile scumpe",
    "Replace only the second with someone from a podcast",
    "Replace the second result and keep the rest",
  ])("asks for clarification instead of dropping a constraint in %s", text => {
    expect(followUp(text, groups, duo, meta)?.kind).toBe("clarify");
  });
  it("only offers groups that can honor the entire edit, in card order", () => {
    const choices = replacementChoices("keep the first and replace the second", groups, meta);
    expect(choices.map(c => c.card.id)).toEqual(groups.opportunities.map(o => o.id));
    expect(choices.find(c => c.card === duo)?.query).toEqual(replaceMember(groups, duo, "a"));
    expect(replacementChoices("Replace the second without a campaign", groups, meta)).toEqual([]);
    expect(replacementChoices("Option 2", groups, meta)).toEqual([]);
    expect(replacementChoices("Compare the first and the second", groups, meta)).toEqual([]);
  });
  it("resolves the selected result and its member separately in one message", () => {
    const card = groups.opportunities[1];
    for (const question of ["I like option 2, but replace the first member",
      "Option 2, change the first name and keep the rest", "Îmi place varianta a doua, dar schimbă prima persoană"]) {
      expect(followUp(question, groups, null, meta)).toMatchObject({ kind: "replace", card, id: card.assignments![0].talentId });
    }
    expect(followUp("Schimbă bugetul la 2000", groups, duo, meta)).toBeNull();
    expect(followUp("Keep the filters but only show hosts", groups, duo, meta)).toBeNull();
    expect(followUp("Vreau 2", groups, duo, meta)).toBeNull();
  });
  it("does not mistake an individual result for a selected group", () => {
    const people = run({ resultType: "people" });
    expect(followUp("Schimbă-l pe al doilea și păstrează restul", people, people.opportunities[0], meta)?.kind).toBe("clarify");
  });
  it("notices data, member and card order changes on resume", () => {
    const saved = snapshot(groups);
    expect(sameResults(saved, groups)).toBe(true);
    expect(sameResults(saved, { ...groups, dataVersion: 9 })).toBe(false);
    expect(sameResults(saved, { ...groups, opportunities: [...groups.opportunities].reverse() })).toBe(false);
    expect(sameResults(saved, { ...groups, opportunities: groups.opportunities.map((o) =>
      ({ ...o, assignments: [...o.assignments!].reverse() })) })).toBe(false);
  });
  it("protects the assigned Role on a replacement and honors pair restrictions", () => {
    expect(duo.assignments?.[0].talentId).toBe("b");
    const q = replaceMember(groups, duo, "b")!;
    expect(q.excludeTalentIds).toEqual(["b"]);
    const next = run(q);
    expect(next.opportunities.map((o) => o.id)).toEqual(["a+c"]);
    const second = replaceMember(next, next.opportunities[0], "a")!;
    expect(second.excludeTalentIds).toEqual(["b","a"]);
    expect(run(second).opportunities.map((o) => o.id)).toEqual(["c+d"]);
  });
  it("checks new candidates before cutting the ranking, and excludes other cards only on request", () => {
    const limited = run({ ...groups.query, limit: 1 });
    const first = limited.opportunities[0];
    const q = replaceMember(limited, first, first.members[1].id)!;
    expect(run(q).opportunities).toHaveLength(1);
    const excludeOthers = replaceMember(groups, duo, "b", { excludeShown: true })!;
    expect(excludeOthers.excludeTalentIds).toContain("c");
    expect(excludeOthers.excludeTalentIds).not.toContain("a");
    expect(run(excludeOthers).opportunities).toHaveLength(0);
  });
  it("keeps project capacity, the other member and budget", () => {
    const projects = run({ resultType: "groups", anchorType: "project", anchorId: "show", simultaneous: true, budget: 120 });
    const card = projects.opportunities.find((o) => o.id === "a+b")!;
    const q = replaceMember(projects, card, "a")!;
    expect(q).toMatchObject({ simultaneous: true, anchorId: "show", budget: 120 });
    expect(run(q).opportunities.map((o) => o.id)).toEqual(["b+d"]);
  });
  it.each(["groups","ideas"] as const)("locks the Anchor and one partner in %s without dropping counts", (resultType) => {
    const answer = run({ resultType, anchorType: "talent", anchorId: "a", groupSize: 3,
      groupConditions: [{ condition: { field: "skillIds", value: "improv" }, operator: "exactly", count: 2 }] });
    const trio = answer.opportunities.find((o) => o.id === "a+b+c")!;
    const cmd = followUp("Schimbă al doilea nume și păstrează restul", answer, trio, meta);
    expect(cmd).toMatchObject({ kind: "replace", id: "b", excludeShown: false });
    expect(replaceMember(answer, trio, "a")).toBeNull();
    expect(run(replaceMember(answer, trio, "b")!).opportunities.map((o) => o.id)).toEqual(["a+c+d"]);
  });
  it("carries chosen factual Talents and evidence to a fixed idea or placement", () => {
    const facts = run({ intent: "facts", skillIds: ["improv"] });
    expect(followUp("Acum fă-mi o idee cu cei doi", facts, null, meta)).toEqual({ kind: "ideas", count: 2 });
    expect(selectedQuery(facts, ["a", "e"], "ideas")).toBeNull();
    for (const type of ["ideas","projects"] as const) {
      const q = selectedQuery(facts, ["b","a"], type)!;
      expect(q).toMatchObject({ anchorId: "b", additionalTalentIds: ["a"], skillIds: ["improv"] });
      const result = run(q);
      expect(result.opportunities[0].members.map((m) => m.id)).toEqual(["a","b"]);
      expect(replaceMember(result, result.opportunities[0], "b")).toBeNull();
    }
  });
  it.each([
    "Păstrează primul invitat, înlocuiește al doilea și fără stand-up comedy",
    "Păstrează primul invitat, schimbă doar al doilea și evită comedia de stand-up.",
    "Keep the first guest, replace only the second and avoid stand-up comedy.",
  ])("keeps improvisation and excludes stand-up only for the new guest for %s", text => {
    const catalogue = loadDataset("data/seed");
    const labels = buildMeta({ data: catalogue, dataVersion: 8, pendingProposalCount: 0 });
    const answer = run({ anchorType: "project", anchorId: "prj_testul_poligraf", resultType: "groups",
      roles: ["guest"], skillIds: ["skl_improvisation"], simultaneous: true }, catalogue);
    const pair = answer.opportunities.find((o) => o.id === "tal_anca_dinicu+tal_catalin_bordea")!;
    const cmd = followUp(text, answer, pair, labels);
    if (cmd?.kind !== "replace") throw new Error("Missing replacement");
    const next = replaceMember(answer, pair, cmd.id, cmd)!;
    expect(replacementChoices(text, answer, labels).find(c => c.card === pair)?.query).toEqual(next);
    expect(next.skillIds).toEqual(answer.query.skillIds);
    expect(next.positions).toContainEqual(expect.objectContaining({ and: expect.arrayContaining([
      { not: { field: "skillIds", value: "skl_standup" } },
    ]) }));
    expect(run(next, catalogue).opportunities.map((o) => o.id)).toEqual(["tal_anca_dinicu+tal_radu_bucalae"]);
  });
});

it.each(["guest", "comedian"] as const)("restores the original %s order after only YouTubers", role => {
  const catalogue = loadDataset("data/seed");
  const original = run({ anchorType: "project", anchorId: "prj_testul_poligraf", roles: [role] }, catalogue);
  const narrowed = run({ ...original.query, talentTypes: ["youtuber"] }, catalogue);
  const turns = [original, narrowed].map(answer => ({
    ...snapshot(answer), query: answer.query, question: "", paused: false, expanded: false,
    replies: [], picked: [], pinned: null, page: 0,
  }));
  for (const text of ["de fapt hai sa ne intoarcem inapoi la toti", "Actually, go back to everyone."]) {
    const restored = previousRoster(text, turns);
    expect(restored?.query).toEqual(original.query);
    expect(snapshot(run(restored!.query, catalogue)).order).toEqual(turns[0].order);
  }
  expect(previousRoster("Înapoi la toți, dar fără artiști", turns)).toBeUndefined();
  expect(previousRoster("Back to everyone", turns.slice(1))).toBeUndefined();
  turns[0].query = { ...original.query, anchorId: "prj_fain_si_simplu" };
  expect(previousRoster("Înapoi la toți", turns)).toBeUndefined();
});
