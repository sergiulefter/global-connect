import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { readSeedFiles } from "../db/seedFiles";
import { ProposalRefusal, readChange, type ChangeInput } from "./change";

// The rules of a Proposal against the real Dataset
// (docs/01-architecture/data-model.md, "Proposals").

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const TANASE = "tal_george_tanase";
const unavailable = { talentId: TANASE, startDate: "2026-12-13", endDate: "2027-02-13" };
/** The two hosts of A fost o Glumă, as an episode of it lists them. */
const HOSTS = [{ talentId: "tal_micutzu", role: "host" }, { talentId: "tal_catalin_bordea", role: "host" }];

/** The error code and message of a change that is refused. */
function refusal(input: ChangeInput, keep?: "changed" | "all", from: ActiveData = data): string {
  try {
    readChange(input, from, keep);
  } catch (error) {
    if (error instanceof ProposalRefusal) return `${error.code}: ${error.message}`;
    throw error;
  }
  return "accepted";
}

describe("Proposal: the allowed combinations", () => {
  it("each entity takes only its own actions", () => {
    const withUna = testData({ talents: [{ id: "tal_inna", unavailable: [["2027-02-10", "2027-02-20"]] }] });
    expect(refusal({ action: "edit", entity: "unavailability", recordId: withUna.unavailability[0].id, after: {} }, undefined, withUna)).toContain("invalid_request: after");
    expect(refusal({ action: "edit", entity: "project", recordId: "prj_a_fost_o_gluma", after: {} })).toContain("invalid_request: action");
    expect(refusal({ action: "edit", entity: "restriction", recordId: "res_x", after: {} })).toContain("invalid_request: action");
  });

  it("add has no recordId and needs after; edit and remove need a recordId; remove has no after", () => {
    expect(refusal({ action: "add", entity: "unavailability", recordId: "una_inna", after: unavailable })).toContain("recordId: must be empty");
    expect(refusal({ action: "add", entity: "unavailability" })).toContain("after: required");
    expect(refusal({ action: "remove", entity: "talent" })).toContain("recordId: required");
    expect(refusal({ action: "edit", entity: "talent", after: { fee: 1 } })).toContain("recordId: required");
    expect(refusal({ action: "remove", entity: "talent", recordId: TANASE, after: { fee: 1 } })).toContain("after: must be empty");
  });

  it("a target that is not in Active Data is not_found", () => {
    expect(refusal({ action: "remove", entity: "talent", recordId: "tal_nobody" })).toContain("not_found");
    expect(refusal({ action: "edit", entity: "talent", recordId: "tal_nobody", after: { fee: 1 } })).toContain("not_found");
    expect(refusal({ action: "remove", entity: "unavailability", recordId: "una_nothing" })).toContain("not_found");
    expect(refusal({ action: "remove", entity: "project", recordId: "prj_nothing" })).toContain("not_found");
    expect(refusal({ action: "remove", entity: "restriction", recordId: "res_nothing" })).toContain("not_found");
  });
});

describe("Proposal: add", () => {
  it("an unavailability: before is empty, the reason is empty when not given", () => {
    const change = readChange({ action: "add", entity: "unavailability", after: unavailable }, data);
    expect(change).toEqual({ action: "add", entity: "unavailability", recordId: null, before: null, after: { ...unavailable, reason: null } });
  });

  it("an unavailability needs a Talent of Active Data and an end not before the start", () => {
    expect(refusal({ action: "add", entity: "unavailability", after: { ...unavailable, talentId: "tal_nobody" } })).toContain("after.talentId");
    expect(refusal({ action: "add", entity: "unavailability", after: { ...unavailable, endDate: "2026-12-01" } })).toContain("after.endDate");
    expect(refusal({ action: "add", entity: "unavailability", after: { ...unavailable, extra: 1 } })).toContain("invalid_request");
  });

  it("a Talent: what is not given is not known; the name is unique and the Division exists", () => {
    const after = { name: "Persoană Nouă", type: "singer", divisionId: "div_externi", isExternal: true };
    const change = readChange({ action: "add", entity: "talent", after }, data);
    expect(change.after).toEqual({ ...after, reach: null, reachTrend: null, bio: null, energyLevel: null, energyType: null, communicationStyle: null, fee: null });
    expect(refusal({ action: "add", entity: "talent", after: { ...after, name: "Antonia" } })).toContain("after.name");
    expect(refusal({ action: "add", entity: "talent", after: { ...after, divisionId: "div_nothing" } })).toContain("after.divisionId");
    expect(refusal({ action: "add", entity: "talent", after: { ...after, type: "dancer" } })).toContain("after.type");
    expect(refusal({ action: "add", entity: "talent", after: { ...after, fee: -1 } })).toContain("after.fee");
  });

  it("a Project: its Parent Project, Brand and Talents exist; an episode needs a parent that has none", () => {
    const after = { title: "Episod nou", type: "episode", parentId: "prj_a_fost_o_gluma", status: "proposed", startDate: "2027-03-01", talents: [...HOSTS] };
    const change = readChange({ action: "add", entity: "project", after: { ...after, talents: [...HOSTS, { talentId: TANASE, role: "guest" }] } }, data);
    expect(change.after).toMatchObject({ parentId: "prj_a_fost_o_gluma", brandId: null, budget: null, returningGuests: false });
    expect(refusal({ action: "add", entity: "project", after: { ...after, parentId: null } })).toContain("after.parentId");
    expect(refusal({ action: "add", entity: "project", after: { ...after, parentId: "prj_nothing" } })).toContain("after.parentId");
    expect(refusal({ action: "add", entity: "project", after: { ...after, parentId: "prj_afg_ep68_alex_velea" } })).toBe("accepted");
    expect(refusal({ action: "add", entity: "project", after: { ...after, brandId: "brd_nothing" } })).toContain("after.brandId");
    expect(refusal({ action: "add", entity: "project", after: { ...after, type: "brand_campaign" } })).toContain("after.brandId");
    expect(refusal({ action: "add", entity: "project", after: { ...after, talents: [{ talentId: "tal_nobody", role: "guest" }] } })).toContain("after.talents");
    const twice = [{ talentId: TANASE, role: "guest" }, { talentId: TANASE, role: "host" }];
    expect(refusal({ action: "add", entity: "project", after: { ...after, talents: twice } })).toContain("after.talents");
  });

  it("a Restriction is stored with the smaller id first, between two different Talents of Active Data", () => {
    const change = readChange({ action: "add", entity: "restriction", after: { talentAId: "tal_smiley", talentBId: "tal_antonia", reason: "dispută" } }, data);
    expect(change.after).toEqual({ talentAId: "tal_antonia", talentBId: "tal_smiley", reason: "dispută" });
    expect(refusal({ action: "add", entity: "restriction", after: { talentAId: TANASE, talentBId: TANASE, reason: "x" } })).toContain("after.talentBId");
    expect(refusal({ action: "add", entity: "restriction", after: { talentAId: TANASE, talentBId: "tal_nobody", reason: "x" } })).toContain("after.talentBId");
    expect(refusal({ action: "add", entity: "restriction", after: { talentAId: TANASE, talentBId: "tal_antonia", reason: " " } })).toContain("after.reason");
  });
});

describe("Proposal: edit and remove", () => {
  const priced = testData({
    talents: [
      { id: "tal_costi", divisionId: "div_a", fee: 1500, genres: ["gen_a"], unavailable: [["2027-02-10", "2027-02-20"]] },
      { id: "tal_peer", divisionId: "div_a", genres: ["gen_a"] },
      { id: "tal_other", divisionId: "div_b", genres: ["gen_a"] },
    ],
  });

  it("an edit holds only the fields that change, with their current values in before", () => {
    const after = { fee: 8000, name: "tal_costi", divisionId: "div_b" };
    const change = readChange({ action: "edit", entity: "talent", recordId: "tal_costi", after }, priced);
    expect(change.before).toEqual({ fee: 1500, divisionId: "div_a" });
    expect(change.after).toEqual({ fee: 8000, divisionId: "div_b" });
  });

  it("an edit that changes nothing is refused when it is made; an approval applies it as written", () => {
    const input: ChangeInput = { action: "edit", entity: "talent", recordId: "tal_costi", after: { fee: 1500 } };
    expect(refusal(input, undefined, priced)).toContain("every field already has this value");
    expect(readChange(input, priced, "all")).toMatchObject({ before: { fee: 1500 }, after: { fee: 1500 } });
    expect(refusal({ ...input, after: {} }, undefined, priced)).toContain("invalid_request");
    expect(refusal({ ...input, after: { id: "tal_other" } }, undefined, priced)).toContain("invalid_request");
  });

  it("an edit may keep the Talent's own name, not take another's; a field may be emptied", () => {
    expect(refusal({ action: "edit", entity: "talent", recordId: "tal_costi_max", after: { name: "Antonia" } })).toContain("after.name");
    const emptied = readChange({ action: "edit", entity: "talent", recordId: "tal_costi", after: { fee: null } }, priced);
    expect(emptied).toMatchObject({ before: { fee: 1500 }, after: { fee: null } });
    expect(refusal({ action: "edit", entity: "talent", recordId: "tal_costi_max", after: { name: null } })).toContain("after.name");
  });

  it("a remove holds the current values in before and nothing in after", () => {
    const unaId = priced.unavailability[0].id;
    const gone = readChange({ action: "remove", entity: "unavailability", recordId: unaId }, priced);
    expect(gone).toEqual({ action: "remove", entity: "unavailability", recordId: unaId, after: null, before: { talentId: "tal_costi", startDate: "2027-02-10", endDate: "2027-02-20", reason: null } });
    const series = readChange({ action: "remove", entity: "project", recordId: "prj_a_fost_o_gluma" }, data);
    const hosts = (series.before?.talents as { talentId: string }[]).map((t) => t.talentId).sort();
    expect(hosts).toEqual(["tal_catalin_bordea", "tal_micutzu"]);
    expect(readChange({ action: "remove", entity: "talent", recordId: "tal_costi" }, priced).before).toMatchObject({ name: "tal_costi", fee: 1500 });
  });
});

describe("Proposal: Active Data keeps the rules of the Dataset", () => {
  const episode = { title: "Episod nou", type: "episode", parentId: "prj_a_fost_o_gluma", status: "proposed", startDate: "2027-03-01" };
  const add = (after: object): ChangeInput => ({ action: "add", entity: "project", after: after as ChangeInput["after"] });

  it("an episode requires a credited host, including when a substitute hosted it", () => {
    const guest = [{ talentId: TANASE, role: "guest" }];
    expect(refusal(add({ ...episode, talents: guest }))).toContain('does not list "tal_micutzu", a host of "prj_a_fost_o_gluma"');
    expect(refusal(add({ ...episode, talents: [...guest, HOSTS[0]] }))).toContain('does not list "tal_catalin_bordea"');
    expect(refusal(add({ ...episode, talents: [...guest, { talentId: "tal_selly", role: "host" }] }))).toBe("accepted");
    expect(refusal(add({ ...episode, talents: [...guest, ...HOSTS] }))).toBe("accepted");
  });

  it("a Project that is not proposed has at least one Talent; a Project linked to nothing is refused", () => {
    const film = { title: "Film nou", type: "film", startDate: "2027-03-01" };
    expect(refusal(add({ ...film, status: "active" }))).toContain("a Project that is active needs at least one Talent");
    expect(refusal(add({ ...film, status: "finished" }))).toContain("needs at least one Talent");
    expect(refusal(add({ ...film, status: "proposed" }))).toContain("cannot be reached from the rest of the data (Graph rule 2)");
    expect(refusal(add({ ...film, status: "active", talents: [{ talentId: TANASE, role: "lead" }] }))).toBe("accepted");
    const withBrand = testData({
      talents: [{ id: "tal_a" }],
      brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
      projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
    });
    expect(refusal(add({ ...film, status: "proposed", brandId: "brd_brizzo_fizz" }), undefined, withBrand)).toBe("accepted");
  });

  it("an External Talent belongs to the Division of the externals: added, edited one field at a time or both", () => {
    const person = { name: "Persoană Nouă", type: "singer" };
    const edit = (after: object): ChangeInput => ({ action: "edit", entity: "talent", recordId: "tal_costi_max", after: after as ChangeInput["after"] });
    expect(refusal({ action: "add", entity: "talent", after: { ...person, divisionId: "div_global_records", isExternal: true } })).toContain("an External Talent belongs to div_externi");
    expect(refusal({ action: "add", entity: "talent", after: { ...person, divisionId: "div_externi", isExternal: true } })).toBe("accepted");
    expect(refusal(edit({ isExternal: true }))).toContain('an External Talent belongs to div_externi, not "div_global_talent_united"');
    expect(refusal(edit({ isExternal: true }), "all")).toContain("an External Talent belongs to div_externi");
    expect(refusal(edit({ isExternal: true, divisionId: "div_externi" }))).toBe("accepted");
    expect(refusal({ action: "edit", entity: "talent", recordId: "tal_codin_maticiuc", after: { divisionId: "div_global_records" } })).toContain("an External Talent belongs to div_externi");
  });

  it("a Talent added by a Proposal may have no Genre, Audience Segment or Project yet", () => {
    expect(refusal({ action: "add", entity: "talent", after: { name: "Persoană Nouă", type: "singer", divisionId: "div_global_records" } })).toBe("accepted");
  });

  it("a removal that would leave a finished Project without a Talent is refused, and names the Project", () => {
    const message = refusal({ action: "remove", entity: "talent", recordId: "tal_antonia" });
    expect(message).toContain("invalid_request: Active Data would break a rule of the Dataset");
    expect(message).toContain("projects prj_levitate, status: a Project that is finished needs at least one Talent");
    expect(refusal({ action: "remove", entity: "talent", recordId: "tal_costi_max" })).toBe("accepted");
  });

  it("values the Store cannot hold are refused when the Proposal is made", () => {
    const tooBig = 2_147_483_648;
    const edit = (after: object): ChangeInput => ({ action: "edit", entity: "talent", recordId: "tal_costi_max", after: after as ChangeInput["after"] });
    expect(refusal(edit({ fee: tooBig }))).toContain("after.fee");
    expect(refusal(edit({ reach: tooBig }))).toContain("after.reach");
    expect(refusal(edit({ fee: tooBig - 1 }))).toBe("accepted");
    expect(refusal(add({ title: "Film", type: "film", status: "proposed", startDate: "2027-03-01", brandId: "brd_brizzo_fizz", budget: tooBig }))).toContain("after.budget");
    expect(refusal({ action: "add", entity: "unavailability", after: { talentId: TANASE, startDate: "0000-01-01", endDate: "2027-01-01" } })).toContain("after.startDate");
    expect(refusal(add({ title: "Film", type: "film", status: "proposed", startDate: "0000-01-01", brandId: "brd_brizzo_fizz" }))).toContain("after.startDate");
    expect(refusal(edit({ bio: "a\u0000b" }))).toContain("after.bio");
    expect(refusal(edit({ name: "a\u0000b" }))).toContain("after.name");
  });
});
