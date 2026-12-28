import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { runEngine } from "@/engine/engine";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults, type QueryInput } from "@/shared/query";
import { rankingSummary, projectAudienceNote } from "./ranking";
import { makeNames } from "./sentences";
import { translate } from "./translate";

const data = loadDataset("data/seed");
const meta = buildMeta({ data, dataVersion: 11, pendingProposalCount: 0 });
function search(anchorId: string, extra: QueryInput = {}) {
  return runEngine(fillQueryDefaults({ anchorType: "talent", anchorId, ...extra }), data, "2026-12-28").opportunities;
}

describe.each(["ro", "en"] as const)("ranking summaries in %s", lang => {
  const names = makeNames(meta, lang);

  it("explains ties including unknown, zero and nearly identical follower counts", () => {
    const [a, b] = search("tal_nane");
    const text = rankingSummary(b, a, names);
    expect(text).toContain(lang === "ro" ? "3,95M" : "3.95M");
    expect(text).toContain("95K");
    expect(text).toBe(rankingSummary(a, b, names));
    b.members[0].reach = 3950001;
    expect(rankingSummary(a, b, names)).toContain(lang === "ro" ? "3.950.001" : "3,950,001");
    b.members[0].reach = null;
    expect(rankingSummary(a, b, names)).toContain(lang === "ro" ? "lipsește" : "missing");
    b.members[0].reach = 0;
    expect(rankingSummary(a, b, names)).not.toContain(lang === "ro" ? "lipsește" : "missing");
    const [x, y] = search("tal_dan_badea");
    expect(rankingSummary(x, y, names)).toContain(translate(lang, "card.unknownFollowers"));
    expect(rankingSummary(x, y, names)).toContain(lang === "ro" ? "fixă" : "fixed");
  });

  it("explains the internal advantage without claiming the other criteria are identical", () => {
    const [a, b] = search("tal_erika_isac");
    expect(rankingSummary(a, b, names)).toContain(translate(lang, "card.homeOnly"));
    const [c, d] = search("tal_gheboasa");
    expect(rankingSummary(c, d, names)).toContain(translate(lang, "card.homeDecides"));
    expect(rankingSummary(c, d, names)).not.toContain(translate(lang, "card.homeOnly"));
  });

  it("keeps an undocumented audience separate from audience fit", () => {
    const rows = search("tal_selly", { resultType: "projects", additionalTalentIds: ["tal_smiley"] });
    const bt = rows.find(o => o.id === "prj_bt_talks")!;
    const fain = rows.find(o => o.id === "prj_fain_si_simplu")!;
    expect(projectAudienceNote(bt, names)).toContain("10/20");
    expect(projectAudienceNote(fain, names)).toBeNull();
    expect(projectAudienceNote(search("tal_nane")[0], names)).toBeNull();
    const summary = rankingSummary(fain, bt, names);
    expect(summary).toContain(translate(lang, "reason.audience.label"));
    expect(summary).toContain(lang === "ro" ? "neutre" : "neutral");
    expect(summary).not.toMatch(/[{}]|prj_/);
  });

  it("names the changing group members and gives the points to the group", () => {
    const [a, b] = search("tal_nane", { resultType: "groups", groupSize: 3 });
    const text = rankingSummary(a, b, names);
    expect(text).toContain(translate(lang, "card.groupWith", { names: "Erika Isac" }));
    expect(text).toContain(translate(lang, "card.groupWith", { names: "Gheboasă" }));
    expect(text).not.toContain("NANE");
    expect(text).toContain("+3");
  });
});
