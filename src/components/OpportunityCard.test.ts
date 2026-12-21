import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { answerQuery } from "@/app/api/opportunities/answer";
import type { Translate } from "@/app/providers";
import { testData } from "@/engine/testData";
import { answerText } from "@/i18n/cardText";
import { makeNames } from "@/i18n/sentences";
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
    const shortTitles = realData.projects.map((p) => names.title(p.id).short);
    const text = answerText(res.value.opportunities, res.value.query, { names, t, meta: realMeta });

    for (const [i, o] of res.value.opportunities.entries()) {
      const { why } = text.cards[i];
      const namesRealProject = shortTitles.some((title) => why?.includes(title));
      expect(namesRealProject, String(why)).toBe(true);

      const html = renderToStaticMarkup(
        createElement(OpportunityRow, {
          o,
          ...text.cards[i],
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

  it("shows what else fits when neither connection nor experience has a Project and filters reach_gap", () => {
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
    const text = answerText([o], res.value.query, { names, t, meta });
    expect(text.cards).toEqual([{ fits: null, met: [], why: t("reason.genre.text", { sharedCount: 1 }), check: null }]);
    const html = renderToStaticMarkup(
      createElement(OpportunityRow, {
        o,
        ...text.cards[0],
        meta,
        t,
        names,
        active: false,
        pinned: false,
        onHover: () => {},
        onOpen: () => {},
      }),
    );
    expect(html).toContain(t("reason.genre.text", { sharedCount: 1 }));
    expect(html).not.toContain("urmăritori între");
    expect(html).not.toContain("4.000");
  });
});
