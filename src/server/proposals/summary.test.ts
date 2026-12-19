import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { readSeedFiles } from "../db/seedFiles";
import { readChange, type ChangeInput } from "./change";
import { summaryOf } from "./summary";

// The one sentence of a Proposal, in the language of the request.

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const ro = (input: ChangeInput, from: ActiveData = data) => summaryOf(readChange(input, from), from, "ro");
const en = (input: ChangeInput, from: ActiveData = data) => summaryOf(readChange(input, from), from, "en");

describe("Proposal summary", () => {
  it("demo step 4: George Tănase unavailable for the next two months", () => {
    const input: ChangeInput = { action: "add", entity: "unavailability", after: { talentId: "tal_george_tanase", startDate: "2026-12-13", endDate: "2027-02-13" } };
    expect(ro(input)).toBe("Se adaugă o perioadă de indisponibilitate pentru George Tănase: 13 dec. 2026 – 13 feb. 2027.");
    expect(en(input)).toBe("Adds an unavailability period for George Tănase: Dec 13, 2026 – Feb 13, 2027.");
  });

  it("a removed unavailability names the Talent and the period it had", () => {
    const fixture = testData({ talents: [{ id: "tal_inna", unavailable: [["2027-02-10", "2027-02-20"]] }] });
    fixture.talents[0].name = "INNA";
    expect(ro({ action: "remove", entity: "unavailability", recordId: fixture.unavailability[0].id }, fixture))
      .toBe("Se șterge perioada de indisponibilitate 10 feb. 2027 – 20 feb. 2027 pentru INNA.");
  });

  it("an edited Talent: each field with its label, the value before and the value after", () => {
    const input: ChangeInput = { action: "edit", entity: "talent", recordId: "tal_costi_max", after: { fee: 8000, divisionId: "div_externi", isExternal: true, type: "actor" } };
    expect(en(input)).toBe("Changes Costi Max: Type: YouTuber → Actor; Division: Global Talent United → Colaboratori externi; External: no → yes; Fee: not known → €8,000.");
    const priced = testData({ talents: [{ id: "tal_costi", type: "youtuber", divisionId: "div_a", fee: 1500 }] });
    expect(en({ action: "edit", entity: "talent", recordId: "tal_costi", after: { fee: 8000 } }, priced)).toBe("Changes tal_costi: Fee: €1,500 → €8,000.");
    expect(ro({ action: "edit", entity: "talent", recordId: "tal_costi", after: { fee: null } }, priced)).toContain("Onorariu: 1.500 € → necunoscut");
  });

  it("a Talent, a Project and a Restriction, added and removed", () => {
    const talent = { name: "Persoană Nouă", type: "singer", divisionId: "div_externi", isExternal: true };
    expect(en({ action: "add", entity: "talent", after: talent })).toBe("Adds a new person: Persoană Nouă (Singer, Colaboratori externi).");
    expect(ro({ action: "remove", entity: "talent", recordId: "tal_costi_max" })).toBe("Se șterge Costi Max din date.");
    const project = { title: "Serial nou", type: "video_series", status: "proposed", startDate: "2027-03-01", talents: [{ talentId: "tal_antonia", role: "host" }] };
    expect(ro({ action: "add", entity: "project", after: project })).toBe("Se adaugă un proiect nou: Serial nou (Serie video).");
    expect(en({ action: "remove", entity: "project", recordId: "prj_a_fost_o_gluma" })).toBe("Removes the project A fost o Glumă cu Bordea și Micutzu.");
    const restriction = { talentAId: "tal_smiley", talentBId: "tal_antonia", reason: "dispute" };
    expect(en({ action: "add", entity: "restriction", after: restriction })).toBe("Adds a restriction: Antonia and Smiley must not appear together.");
  });
});
