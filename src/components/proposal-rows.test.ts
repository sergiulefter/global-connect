import { describe, expect, it } from "vitest";
import type { Meta } from "@/shared/api";
import { proposalMembers, proposalRows, shownValue } from "./proposal-rows";

const meta = {
  talents: [
    {
      id: "tal_a",
      name: "Drăcea",
      type: "host",
      divisionId: "div_b",
      isExternal: false,
      reach: 1000,
    },
  ],
  divisions: [
    { id: "div_a", name: "Global Records" },
    { id: "div_b", name: "Global Talent United" },
  ],
  projects: [
    {
      id: "prj_s",
      title: "A fost o Glumă",
      type: "video_series",
      parentId: null,
      brandId: null,
      talentIds: [],
    },
  ],
  brands: [],
} as unknown as Meta;

describe("proposalRows", () => {
  it("shows an add by its values, without the ones not known", () => {
    const rows = proposalRows({
      action: "add",
      entity: "unavailability",
      before: null,
      after: {
        talentId: "tal_a",
        startDate: "2027-01-01",
        endDate: "2027-02-28",
        reason: null,
      },
    });
    expect(rows.map((r) => r.field)).toEqual([
      "talentId",
      "startDate",
      "endDate",
    ]);
    expect(rows.every((r) => !r.changed)).toBe(true);
  });

  it("shows a remove by what it takes away", () => {
    const rows = proposalRows({
      action: "remove",
      entity: "restriction",
      before: { talentAId: "a", talentBId: "b", reason: "x" },
      after: null,
    });
    expect(rows.map((r) => [r.field, r.after])).toEqual([
      ["talentAId", null],
      ["talentBId", null],
      ["reason", null],
    ]);
  });

  it("marks the changed fields of an edit, in the order of data-model.md, keeping empty values", () => {
    const rows = proposalRows({
      action: "edit",
      entity: "talent",
      before: { fee: null, name: "A" },
      after: { fee: 2500, name: "A" },
    });
    expect(rows).toEqual([
      { field: "name", before: "A", after: "A", changed: false },
      { field: "fee", before: null, after: 2500, changed: true },
    ]);
  });
});

describe("shownValue", () => {
  it("names a Talent and gives the index of its Division", () => {
    expect(
      shownValue("unavailability", "talentId", "tal_a", meta, "ro"),
    ).toEqual({ text: "Drăcea", divisionIndex: 1 });
  });

  it("says when a named record no longer exists", () => {
    expect(
      shownValue("restriction", "talentAId", "tal_gone", meta, "en").text,
    ).toBe("Record no longer exists");
  });

  it("labels enums by entity and formats money and empty values", () => {
    expect(shownValue("project", "type", "video_series", meta, "en").text).toBe(
      "Video series",
    );
    expect(shownValue("talent", "fee", 2500, meta, "en").text).toBe("€2,500");
    expect(shownValue("talent", "bio", null, meta, "ro").text).toBe(
      "necunoscut",
    );
    expect(shownValue("project", "parentId", "prj_s", meta, "ro").text).toBe(
      "A fost o Glumă",
    );
  });
});

describe("proposalMembers", () => {
  it("lights the Talents and Projects a Proposal touches, once each, skipping records not in Active Data", () => {
    const members = proposalMembers(
      {
        entity: "project",
        recordId: null,
        before: null,
        after: {
          title: "Nou",
          parentId: "prj_s",
          talents: [
            { talentId: "tal_a", role: "guest" },
            { talentId: "tal_new", role: "host" },
          ],
        },
      },
      meta,
    );
    expect(members).toEqual([
      { id: "prj_s", name: "A fost o Glumă" },
      { id: "tal_a", name: "Drăcea" },
    ]);
  });

  it("lights the Talent of an unavailability", () => {
    expect(
      proposalMembers({ entity: "unavailability", recordId: null, before: null, after: { talentId: "tal_a" } }, meta),
    ).toEqual([{ id: "tal_a", name: "Drăcea" }]);
  });
});

it("shows both pieces of the calendar after releasing one day", () => {
  const rows = proposalRows({ action: "edit", entity: "unavailability",
    before: { talentId: "tal_a", startDate: "2027-02-10", endDate: "2027-02-20" },
    after: { availableFrom: "2027-02-15", availableTo: "2027-02-15" } });
  expect(rows[1].after).toHaveLength(2);
  for (const lang of ["ro", "en"] as const) {
    const { text } = shownValue("unavailability", rows[1].field, rows[1].after, meta, lang);
    expect(text).toMatch(/10.*14.*16.*20/);
  }
});
