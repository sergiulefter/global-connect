import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { answerQuery } from "@/app/api/opportunities/answer";
import type { Translate } from "@/app/providers";
import { testData } from "@/engine/testData";
import { cardReasons, makeNames } from "@/i18n/sentences";
import { translate } from "@/i18n/translate";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults } from "@/shared/query";
import { OpportunityRow } from "./OpportunityCard";

describe("OpportunityCard (Point 3)", () => {
  const realData = loadDataset("data/seed");
  const realStore = { data: realData, dataVersion: 8, pendingProposalCount: 0 };
  const realMeta = buildMeta(realStore);

  it.each(["ro", "en"] as const)("names a real Project on every card reason for Poligraf guests and omits score, rank, fee, unknowns and reach_gap in %s", (lang) => {
    const names = makeNames(realMeta, lang);
    const t: Translate = (key, params) => translate(lang, key, params);
    const res = answerQuery(
      fillQueryDefaults({ anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] }),
      realStore,
      "2026-12-19",
    );
    if (!res.ok) throw new Error(res.message);
    const projectTitles = realData.projects.map((p) => p.title);

    for (const o of res.value.opportunities) {
      const reasons = cardReasons(o, names);
      expect(reasons.length).toBeGreaterThanOrEqual(1);
      expect(reasons.length).toBeLessThanOrEqual(2);
      for (const line of reasons) {
        const namesRealProject = projectTitles.some((title) => line.includes(title));
        const isFallback = line === t("card.noProjectReason");
        expect(namesRealProject || isFallback, line).toBe(true);
      }

      const html = renderToStaticMarkup(
        createElement(OpportunityRow, {
          o,
          positions: [],
          rules: [],
          meta: realMeta,
          t,
          names,
          active: false,
          pinned: false,
          onHover: () => {},
          onOpen: () => {},
        }),
      );
      expect(html).not.toContain("bg-meter-fill");
      expect(html).not.toContain(t("card.whyFirst"));
      expect(html).not.toContain(t("card.feeUnknown"));
      expect(html).not.toContain("€");
      expect(html).not.toContain(t("card.unknownCount", { n: o.unknowns.length }));
      expect(html).not.toContain(t("risk.reach_gap", { names: "" }).slice(0, 14));
    }
  });

  it("shows the fallback sentence when neither connection nor experience has a Project and filters reach_gap", () => {
    const data = testData({
      talents: [
        { id: "tal_anchor", reach: 5_000_000, genres: ["pop"] },
        { id: "tal_cand", reach: 1_000, genres: ["pop"], fee: 4000 },
      ],
    });
    const store = { data, dataVersion: 1, pendingProposalCount: 0 };
    const meta = buildMeta(store);
    const names = makeNames(meta, "ro");
    const t: Translate = (key, params) => translate("ro", key, params);
    const res = answerQuery(fillQueryDefaults({ anchorType: "talent", anchorId: "tal_anchor" }), store, "2026-12-19");
    if (!res.ok) throw new Error(res.message);
    const [o] = res.value.opportunities;
    expect(o.risks.some((r) => r.code === "reach_gap")).toBe(true);
    expect(cardReasons(o, names)).toEqual([t("card.noProjectReason")]);
    const html = renderToStaticMarkup(
      createElement(OpportunityRow, {
        o,
        positions: [],
        rules: [],
        meta,
        t,
        names,
        active: false,
        pinned: false,
        onHover: () => {},
        onOpen: () => {},
      }),
    );
    expect(html).toContain(t("card.noProjectReason"));
    expect(html).not.toContain("urmăritori între");
    expect(html).not.toContain("4.000");
  });
});
