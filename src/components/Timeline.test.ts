import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { buildMeta } from "../app/api/meta/meta";
import { answerQuery } from "../app/api/opportunities/answer";
import { testData } from "../engine/testData";
import { makeNames } from "../i18n/sentences";
import { translate } from "../i18n/translate";
import { fillQueryDefaults } from "../shared/query";
import type { Labels } from "./condition-labels";
import { snapshot, type Turn } from "./conversation-state";
import { PriorTurns } from "./Conversation";
import { ResultToggle } from "./ResultToggle";
import { FactList } from "./FactList";

const data = testData({
  talents: Array.from({ length: 11 }, (_, i) => ({ id: "tal_" + String(i).padStart(2, "0"), reach: 100 })),
});
const store = { data, dataVersion: 8, pendingProposalCount: 0 };
const meta = buildMeta(store);
const t: Labels["t"] = (key, params) => translate("en", key, params);
const labels = { meta, t, names: makeNames(meta, "en") };

function turn(question: string, expanded = false): Turn {
  const result = answerQuery(fillQueryDefaults({ resultType: "groups" }), store, "2026-12-18");
  if (!result.ok) throw new Error(result.message);
  return { ...snapshot(result.value), query: result.value.query, question, expanded, answer: result.value,
    picked: [], page: 0, pinned: null, replies: [], paused: false };
}

const render = (turns: Turn[]) => renderToStaticMarkup(createElement(PriorTurns, {
  turns, ...labels, restore: () => {}, expand: () => {},
}));

it("keeps follow-ups below their cards and expands only the requested answer", () => {
  const first = turn("Original question");
  first.replies.push({ text: "I like option two", labels: ["tal_01"] });
  const html = render([first, turn("Another question", true)]);
  const [before, after] = html.split("Another question");
  expect(before.indexOf("Original question")).toBeLessThan(before.indexOf("Show 7 more results"));
  expect(before.indexOf("Show 7 more results")).toBeGreaterThan(0);
  expect(before.indexOf("I like option two")).toBeGreaterThan(before.indexOf("Show 7 more results"));
  expect(before.match(/aria-label="About /g)).toHaveLength(3);
  expect(after.match(/aria-label="About /g)).toHaveLength(10);
  expect(before).not.toContain("bg-meter-fill");
  expect(after).not.toContain("bg-meter-fill");
  expect(after).toContain("Show only the first 3");
});

it("keeps the first three names between messages after reloading without stored cards", () => {
  const first = turn("Question before reload");
  first.answer = undefined;
  const html = render([first, turn("Follow-up")]).split("Follow-up")[0];
  expect(html).toContain("tal_03");
  expect(html).not.toContain("tal_04");
  expect(html).toContain("Show 7 more results");
});

it("only shows a disclosure when there are more than three entries", () => {
  const renderButton = (count: number) => renderToStaticMarkup(createElement(ResultToggle, {
    count, t, expanded: false, change: () => {},
  }));
  for (const n of [0,1,2,3]) expect(renderButton(n)).toBe("");
  expect(renderButton(4)).toContain("Show 1 more result");
});

it("previews three factual results, then makes the paged list available without scores", () => {
  const rows = data.talents.map(({ id }) => ({ talentId: id, credits: [], skillIds: [], audienceSegmentIds: [] }));
  const facts = (expanded: boolean) => renderToStaticMarkup(createElement(FactList, {
    ...labels, rows, display: { expanded, change: () => {} },
  }));
  expect(facts(false)).toContain("tal_02");
  expect(facts(false)).not.toContain("tal_03");
  expect(facts(false)).toContain("Show 8 more results");
  expect(facts(true)).toContain("tal_09");
  expect(facts(true)).toContain(t("history.page", { page: 1, total: 2 }));
  expect(facts(true)).not.toContain("bg-meter-fill");
});
