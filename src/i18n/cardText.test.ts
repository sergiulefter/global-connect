import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { answerQuery } from "@/app/api/opportunities/answer";
import type { Translate } from "@/app/providers";
import { OpportunityRow } from "@/components/OpportunityCard";
import { chipsFor } from "@/components/query-chips";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults } from "@/shared/query";
import { answerText, creditText, factLine, fitsLine, formatLine, LINE_MAX, opportunityName, placementLine } from "./cardText";
import { makeNames } from "./sentences";
import { SHORT_TITLE_MAX } from "./titles";
import { translate } from "./translate";

/*
  The rule of design-system.md, "Text of an answer", over the real Dataset:
  a line names at most one Project, stays within LINE_MAX, joins nothing with
  "·" and never holds a long catalogue title.
*/
const data = loadDataset("data/seed");
const store = { data, dataVersion: 8, pendingProposalCount: 0 };
const meta = buildMeta(store);
const longTitles = data.projects.map((p) => p.title).filter((title) => title.length > SHORT_TITLE_MAX);

type Input = Parameters<typeof fillQueryDefaults>[0];
const answer = (input: Input) => {
  const res = answerQuery(fillQueryDefaults(input), store, "2026-12-19");
  if (!res.ok) throw new Error(res.message);
  return res.value;
};

const talents = data.talents.map((t) => ({ anchorType: "talent", anchorId: t.id }) as const);
const projects = data.projects.filter((_, i) => i % 6 === 0).map((p) => ({ anchorType: "project", anchorId: p.id }) as const);
const some = talents.filter((_, i) => i % 5 === 0);
const RANKED: Record<string, Input[]> = {
  "people for a Talent": talents,
  "people for a Project": projects,
  "groups for a Talent": some.map((a) => ({ ...a, resultType: "groups", groupSize: 2 })),
  "groups for a Project": projects.slice(0, 12).map((a) => ({ ...a, resultType: "groups", groupSize: 3 })),
  "groups by Role": [{ resultType: "groups", groupSize: 2, projectType: "live_show", roleSlots: ["host", "comedian"] }],
  "Projects for a Talent": some.map((a) => ({ ...a, resultType: "projects" })),
  "Ideas": some.map((a) => ({ ...a, resultType: "ideas", groupSize: 2 })),
};

function check(line: string | null) {
  if (line === null) return;
  expect(line.length, line).toBeLessThanOrEqual(LINE_MAX);
  expect(line, line).not.toContain(" · ");
  expect(line.match(/[„“]/g)?.length ?? 0, line).toBeLessThanOrEqual(1);
  expect(longTitles.find((title) => line.includes(title)), line).toBeUndefined();
}

describe.each(["ro", "en"] as const)("text of an answer in %s", (lang) => {
  const names = makeNames(meta, lang);
  const t: Translate = (key, params) => translate(lang, key, params);

  it.each(Object.entries(RANKED))("keeps every line of %s within the rule", (_, inputs) => {
    let cards = 0;
    for (const input of inputs) {
      const { opportunities: list, ideaFormats, query } = answer(input);
      const text = answerText(list, query, { names, t, meta });
      text.shared.forEach(check);
      list.forEach((o, i) => {
        cards++;
        const { why, check: risk } = text.cards[i];
        [...text.cards[i].met, why, risk, fitsLine(o, names), placementLine(o, names)].forEach(check);
        if (o.project) expect(opportunityName(o, names).length).toBeLessThanOrEqual(SHORT_TITLE_MAX);
        const html = renderToStaticMarkup(createElement(OpportunityRow, {
          o, ...text.cards[i], meta, t, names, active: false, pinned: false, onHover() {}, onOpen() {},
        }));
        expect(longTitles.find((title) => html.includes(title))).toBeUndefined();
      });
      ideaFormats?.forEach((format) => check(formatLine(format, names)));
    }
    expect(cards).toBeGreaterThan(0);
  }, 60_000);

  it("does not repeat a reason while a card has another one", () => {
    const { opportunities: list, query } = answer(RANKED["groups by Role"][0]);
    const why = answerText(list, query, { names, t, meta }).cards.map((card) => card.why);
    expect(new Set(why.slice(0, 3)).size).toBe(3);
  });

  it("shows on every card who meets each condition of the question", () => {
    const history = (projectId: string) => ({ history: { projectId, min: 1 } });
    const inputs = [
      { resultType: "groups", groupSize: 2, positions: [history("prj_nibiru"), history("prj_iumor_s14")] },
      { resultType: "groups", groupSize: 3, groupConditions: [{ operator: "at_least", count: 2, condition: history("prj_testul_poligraf") }] },
    ] as Input[];
    for (const input of inputs) {
      const { opportunities: list, query } = answer(input);
      const { cards } = answerText(list, query, { names, t, meta });
      expect(cards.length).toBeGreaterThan(0);
      for (const [i, card] of cards.entries()) {
        expect(card.met).toHaveLength((input.positions ?? input.groupConditions)!.length);
        card.met.forEach(check);
        expect(list[i].members.some((m) => card.met[0].includes(m.name.replace(/ \(.*/, "")))).toBe(true);
        expect(card.why).not.toBe(t("card.noProjectReason"));
      }
    }
  });

  it("keeps the lines of a factual list within the rule", () => {
    const { facts } = answer({ intent: "facts", condition: { history: { projectId: "prj_testul_poligraf", min: 1 } } });
    expect(facts?.length).toBeGreaterThan(0);
    facts!.forEach((fact) => check(factLine(fact, names)));
  });

  it("names every credit of a Project list with its short name", () => {
    for (const p of data.projects) {
      const row = { projectId: p.id, type: p.type, participants: [{ talentId: "tal_inna", role: "lead" }] };
      const credit = creditText(row as unknown as Parameters<typeof creditText>[0], names);
      expect(credit.name.length, p.title).toBeLessThanOrEqual(SHORT_TITLE_MAX);
      credit.roles.forEach(check);
    }
  });

  it("gives every Filter chip a short value that is never joined with a separator", () => {
    const query = fillQueryDefaults({
      resultType: "groups", groupSize: 3, platforms: ["tiktok", "youtube", "instagram", "live"],
      positions: [{ field: "skillIds", value: "skl_live_singing" }, { history: { projectId: "prj_nibiru", min: 3 } }],
    } as Input);
    const chips = chipsFor(query, meta, names, t);
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(chip.value.length, chip.value).toBeLessThanOrEqual(SHORT_TITLE_MAX);
      expect(chip.value).not.toContain(" · ");
    }
  });
});
