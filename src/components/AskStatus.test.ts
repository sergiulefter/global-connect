import { campaignReply, clarificationReply } from "./clarification";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { answerQuery } from "@/app/api/opportunities/answer";
import type { Translate } from "@/app/providers";
import { querySentence } from "@/i18n/describe";
import type { MessageKey } from "@/i18n/messages";
import { makeNames } from "@/i18n/sentences";
import { translate } from "@/i18n/translate";
import { loadDataset } from "@/server/db/seedFiles";
import { defaultQuery, interpretAnswerSchema, scopeReasonSchema, type ScopeReason } from "@/shared/api";
import { fillQueryDefaults, type Query } from "@/shared/query";
import { AskStatus, isRefusal } from "./Conversation";

const data = loadDataset("data/seed");
const store = { data, dataVersion: 8, pendingProposalCount: 0 };
const meta = buildMeta(store);

function simulatedRefusal(reason: ScopeReason | undefined, nearest: Query[] = []) {
  return interpretAnswerSchema.parse({
    query: defaultQuery(),
    warnings: [{ code: "out_of_scope", params: reason ? { reason } : {} }],
    notApplied: [],
    nearest,
  });
}

describe("AskStatus refusals with simulated Interpret responses", () => {
  it.each(["ro", "en"] as const)("renders the Scope Reason text without the previous-search prefix and turns nearest Queries into runnable buttons in %s", (lang) => {
    const names = makeNames(meta, lang);
    const t: Translate = (key, params) => translate(lang, key, params);

    const cases: { prompt: string; reason: ScopeReason; nearest: Query[] }[] = [
      {
        prompt: "cat costa inna",
        reason: "price",
        nearest: [
          fillQueryDefaults({ anchorType: "talent", anchorId: "tal_inna", collaboration: "worked_before" }),
          fillQueryDefaults({ intent: "facts", resultType: "projects", projectFacts: { kind: "songs", talentId: "tal_inna" } }),
        ],
      },
      {
        prompt: "Fă-mi un plan de campanie.",
        reason: "plan",
        nearest: [
          fillQueryDefaults({ platforms: ["instagram"] }),
          fillQueryDefaults({ platforms: ["tiktok"] }),
        ],
      },
      {
        prompt: "Am nevoie de cineva pentru o campanie de vară",
        reason: "campaign_brief",
        nearest: [
          fillQueryDefaults({ resultType: "people", platforms: ["instagram"] }),
          fillQueryDefaults({ resultType: "people", platforms: ["tiktok"] }),
          fillQueryDefaults({ resultType: "people", platforms: ["youtube"] }),
        ],
      },
      {
        prompt: "ce poți să faci?",
        reason: "chat",
        nearest: [
          fillQueryDefaults({ intent: "facts", resultType: "projects", projectFacts: { kind: "relationship", talentId: "tal_smiley", withTalentId: "tal_alex_velea" } }),
          fillQueryDefaults({ anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] }),
          fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", additionalTalentIds: ["tal_the_motans"], resultType: "ideas" }),
        ],
      },
    ];

    for (const item of cases) {
      const simulated = simulatedRefusal(item.reason, item.nearest);
      expect(isRefusal(simulated), item.prompt).toBe(true);

      const html = renderToStaticMarkup(
        createElement(AskStatus, {
          ask: { status: "idle", warnings: simulated.warnings, nearest: simulated.nearest },
          meta,
          names,
          t,
          onChooseNearest: () => {},
        }),
      );

      expect(html, item.prompt).toContain(t(`warnings.${item.reason}` as MessageKey));
      expect(html, item.prompt).not.toContain(t("warnings.outOfScopePrevious"));
      expect(html.match(/<button\b/g), item.prompt).toHaveLength(item.nearest.length);

      for (const q of simulated.nearest) {
        expect(html, item.prompt).toContain(querySentence(q, names, meta, t));
        // Each Nearest Query button runs directly against the Engine without a model and produces valid results.
        const answer = answerQuery(q, store, "2026-12-19");
        expect(answer.ok, item.prompt).toBe(true);
        if (answer.ok) {
          const count =
            answer.value.opportunities.length +
            (answer.value.facts?.length ?? 0) +
            (answer.value.projectFacts?.credits.length ?? 0);
          expect(count, item.prompt).toBeGreaterThan(0);
        }
      }
    }
  });

  it.each(["ro", "en"] as const)("renders a localized message for every Scope Reason and generic out_of_scope in %s", (lang) => {
    const names = makeNames(meta, lang);
    const t: Translate = (key, params) => translate(lang, key, params);

    for (const reason of [...scopeReasonSchema.options, undefined]) {
      const simulated = simulatedRefusal(reason);
      expect(isRefusal(simulated)).toBe(true);
      const html = renderToStaticMarkup(
        createElement(AskStatus, {
          ask: { status: "idle", warnings: simulated.warnings, nearest: simulated.nearest },
          meta,
          names,
          t,
          onChooseNearest: () => {},
        }),
      );
      const expected = reason ? t(`warnings.${reason}` as MessageKey) : t("warnings.out_of_scope");
      expect(html).toContain(expected);
      expect(html).not.toContain(t("warnings.outOfScopePrevious"));
      expect(html).not.toContain("<button");
    }
  });

  it.each(["ro", "en"] as const)("distinguishes songwriting from video production in %s", lang => {
    const t: Translate = (key, params) => translate(lang, key, params);
    const result = simulatedRefusal("missing_credits");
    expect(isRefusal(result)).toBe(true);
    for (const [refusedQuestion, key] of [
      ["Who composed the song?", "warnings.songwriting"],
      ["Dar versurile?", "warnings.songwriting"],
      ["Cine a produs videoclipul?", "warnings.missing_credits"],
    ] as const) {
      const html = renderToStaticMarkup(createElement(AskStatus, {
        ask: { status: "idle", warnings: result.warnings, refusedQuestion },
        meta, names: makeNames(meta, lang), t, onChooseNearest: () => {},
      }));
      expect(html).toContain(t(key));
    }
  });

  it("renders error notices and unknown_name warnings cleanly", () => {
    const names = makeNames(meta, "ro");
    const t: Translate = (key, params) => translate("ro", key, params);

    const errHtml = renderToStaticMarkup(
      createElement(AskStatus, {
        ask: { status: "error", code: "ai_unreachable" },
        meta,
        names,
        t,
        onChooseNearest: () => {},
      }),
    );
    expect(errHtml).toContain(t("errors.ai_unreachable"));

    const warnHtml = renderToStaticMarkup(
      createElement(AskStatus, {
        ask: { status: "idle", warnings: [{ code: "unknown_name", params: { name: "Xyz" } }] },
        meta,
        names,
        t,
        onChooseNearest: () => {},
      }),
    );
    expect(warnHtml).toContain(t("warnings.unknown_name", { name: "Xyz" }));
  });
});

it("keeps the original budget for a typed campaign target and releases it for a new question", () => {
  const refusedQuestion = "Who fits a Brizzo Fizz campaign for €5000?";
  const ask = { ...simulatedRefusal("campaign_target"), refusedQuestion,
    submitted: fillQueryDefaults({ projectType: "brand_campaign", budget: 5000, unverified: [refusedQuestion] }) };
  const segment = meta.audienceSegments[0];
  const platform = clarificationReply(ask, "Pe TikTok", meta)!;
  expect(platform).toMatchObject({ platforms: ["tiktok"], budget: 5000, unverified: [] });
  expect(clarificationReply(ask, segment.nameEn, meta)).toMatchObject({ audienceSegmentIds: [segment.id], budget: 5000 });
  expect(clarificationReply(ask, "Instagram and YouTube", meta)).toBeUndefined();
  expect(campaignReply(ask, "Urban Gen Z festival fans")).toBe(refusedQuestion + "\nUrban Gen Z festival fans");
  expect(campaignReply(ask, "Pe ce piese apare Delia?")).toBeUndefined();
  expect(campaignReply(ask, "Recommend someone for a film")).toBeUndefined();
  const response = answerQuery(platform, store, "2026-12-25");
  expect(response.ok && response.value.opportunities.length).toBe(10);
});

it("labels both collaboration choices and accepts replies without applying them to older cards", () => {
  const nearest = [undefined, "collaborators" as const].map(countBy => fillQueryDefaults({
    intent: "facts", condition: { history: { link: "direct", countBy, max: 5 } },
  }));
  const ask = { ...simulatedRefusal("collaboration_unit", nearest), refusedQuestion: "Who has at most five collaborations?" };
  expect(clarificationReply(ask, "proiecte comune", meta)).toEqual(ask.nearest[0]);
  expect(clarificationReply(ask, "a doua", meta)).toEqual(ask.nearest[1]);
  expect(clarificationReply(ask, "Distinct partners", meta)).toEqual(ask.nearest[1]);
  expect(clarificationReply(ask, "Who worked with Delia?", meta)).toBeUndefined();
  for (const lang of ["ro", "en"] as const) {
    const t: Translate = (key, params) => translate(lang, key, params);
    const html = renderToStaticMarkup(createElement(AskStatus, {
      ask: { status: "idle", ...ask }, meta, names: makeNames(meta, lang), t, onChooseNearest: () => {},
    }));
    for (const key of ["history.sharedProjects", "history.partners", "chat.countExample"] as const) expect(html).toContain(t(key));
  }
});

it.each(["ro", "en"] as const)("offers the same guest choices by button and typed reply in %s", lang => {
  const nearest = [fillQueryDefaults({ roles: ["guest"] }), fillQueryDefaults({ positions: [{ history: { types: ["song"] } }] })];
  const ask = { ...simulatedRefusal("guest_credits", nearest), refusedQuestion: "Find two guests with one song and another video." };
  const t: Translate = (key, params) => translate(lang, key, params);
  const html = renderToStaticMarkup(createElement(AskStatus, {
    ask: { status: "idle", ...ask }, meta, names: makeNames(meta, lang), t, onChooseNearest: () => {},
  }));
  expect(html).toContain(t("warnings.guest_credits"));
  for (const [i, label] of [t("chat.creditsEach"), t("chat.creditsSplit")].entries()) {
    expect(html).toContain(label);
    expect(clarificationReply(ask, label, meta)).toEqual(ask.nearest[i]);
    expect(clarificationReply(ask, String(i + 1), meta)).toEqual(ask.nearest[i]);
  }
  expect(clarificationReply(ask, "a doua", meta)).toEqual(ask.nearest[1]);
  expect(clarificationReply(ask, "Who fits Delia?", meta)).toBeUndefined();
});
