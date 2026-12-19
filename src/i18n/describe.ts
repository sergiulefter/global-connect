/*
  Builds one human sentence from a Query (docs/02-ui/screens/ask.md,
  "Answer line"), without AI. Also returns which Filter Chip fields are
  already stated by the sentence so the chip row only shows the rest.
*/
import type { Translate } from "@/app/providers";
import { anchorLabel, type ChipField } from "@/components/query-chips";
import { formatDate, formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/messages";
import type { Names } from "@/i18n/sentences";
import type { Meta } from "@/shared/api";
import type { Condition } from "@/shared/condition";
import type { Query } from "@/shared/query";

const MAX_QUALIFIERS = 4;

export interface DescribedQuery {
  text: string;
  covered: Set<ChipField>;
}

function genreNames(ids: readonly string[], meta: Meta, lang: Names["lang"]): string[] {
  return ids.map((id) => {
    const g = meta.genres.find((x) => x.id === id);
    return g ? (lang === "ro" ? g.nameRo : g.nameEn) : id;
  });
}

function describeSimpleHistory(condition: Condition, names: Names, t: Translate): string | null {
  if (!("history" in condition)) return null;
  const h = condition.history;
  // Keep complex history filters with brand, withRoles, status, link or date range in the chip row.
  if (h.brandId || h.withRoles?.length || h.status || h.link || h.from || h.to || h.types?.length) return null;
  const min = h.min;
  const max = h.max;
  const countPart =
    max === 0
      ? null
      : min !== undefined && min === max
        ? min === 1
          ? t("describe.factsExactOne")
          : t("describe.factsExact", { n: min })
        : min !== undefined && min > 1 && max === undefined
          ? t("describe.factsAtLeast", { n: min })
          : max !== undefined && min === undefined
            ? t("describe.factsAtMost", { n: max })
            : null;
  if (min !== undefined && max !== undefined && min !== max) return null;

  if (h.projectId && !h.withTalentId) {
    const project = names.project(h.projectId);
    if (max === 0 && !h.roles?.length) return t("describe.factsNotAtProject", { project });
    if (max === 0) return null;
    const base = h.roles?.length
      ? t("describe.factsRolesAt", { roles: names.list(h.roles.map((r) => names.enumLabel("role", r))), project })
      : t("describe.factsPeopleAt", { project });
    return countPart ? `${base} ${countPart}` : base;
  }

  if (h.withTalentId && !h.projectId && !h.roles?.length) {
    const name = names.talent(h.withTalentId);
    if (max === 0) return t("describe.factsNotWorkedWith", { name });
    const base = t("describe.factsWorkedWith", { name });
    return countPart ? `${base} ${countPart}` : base;
  }

  return null;
}

export function describeQuery(query: Query, names: Names, meta: Meta, t: Translate): DescribedQuery {
  const covered = new Set<ChipField>();

  if (query.unverified.length > 0) {
    covered.add("unverified");
    return { text: t("describe.paused", { text: names.list(query.unverified) }), covered };
  }

  if (query.projectFacts) {
    covered.add("intent");
    const pf = query.projectFacts;
    const subjects = names.list([names.talent(pf.talentId), ...(pf.withTalentId ? [names.talent(pf.withTalentId)] : [])]);
    const parts: string[] = [
      pf.withTalentId && (pf.kind === "relationship" || pf.kind === "projects")
        ? t("describe.factsTogether", { names: subjects })
        : t("describe.factsKindWith", { kind: t(`credits.${pf.kind}` as MessageKey), names: subjects }),
    ];
    if (pf.projectId) parts.push(t("describe.factsAtProject", { project: names.project(pf.projectId) }));
    if (pf.castOnly) parts.push(t("describe.castOnly"));
    if (pf.guestOnly) parts.push(t("describe.guestsOnly"));
    if (pf.from && pf.to) parts.push(t("describe.period", { start: formatDate(pf.from, names.lang), end: formatDate(pf.to, names.lang) }));
    return { text: parts.join(", "), covered };
  }

  const qualifiers: string[] = [];
  const addQualifier = (field: ChipField, phrase: string) => {
    if (qualifiers.length >= MAX_QUALIFIERS) return;
    qualifiers.push(phrase);
    covered.add(field);
  };

  let head: string;

  if (query.intent === "facts") {
    covered.add("intent");
    const historyHead = query.condition ? describeSimpleHistory(query.condition, names, t) : null;
    if (historyHead) {
      head = historyHead;
      covered.add("condition");
    } else {
      head = t("describe.people");
    }
  } else {
    covered.add("resultType");
    const anchor = query.anchorType ? anchorLabel(query, meta, names) : "";
    const allNames = anchor
      ? names.list([anchor, ...query.additionalTalentIds.map(names.talent)])
      : "";
    if (query.anchorType) covered.add("anchor");
    if (query.additionalTalentIds.length) covered.add("additionalTalentIds");

    if (query.resultType === "ideas") {
      head = query.additionalTalentIds.length > 0
        ? t("describe.ideaFixed", { names: allNames })
        : t("describe.ideasFor", { n: query.groupSize, anchor });
    } else if (query.resultType === "projects") {
      head = t("describe.projectsFor", { anchor: allNames });
    } else if (query.resultType === "groups") {
      if (!query.anchorType) {
        head = t("describe.groups", { n: query.groupSize });
      } else if (query.anchorType === "talent") {
        head = t("describe.groupsWith", { n: query.groupSize, anchor });
      } else {
        head = t("describe.groupsFor", { n: query.groupSize, anchor });
      }
    } else {
      head = query.anchorType ? t("describe.peopleFor", { anchor }) : t("describe.people");
    }
  }

  if (query.projectType) {
    addQualifier(
      "projectType",
      t("describe.forProjectType", { projectType: t(`describe.projectType.${query.projectType}` as MessageKey) }),
    );
  }
  if (query.nonMusic) {
    addQualifier("nonMusic", t("describe.nonMusic"));
  }
  if (query.roles.length > 0 && query.roles.length <= 2) {
    addQualifier("roles", t("describe.asRoles", { roles: names.list(query.roles.map((r) => names.enumLabel("role", r).toLowerCase())) }));
  }
  if (query.talentTypes.length > 0 && query.talentTypes.length <= 2) {
    addQualifier("talentTypes", names.list(query.talentTypes.map((v) => names.enumLabel("talentType", v).toLowerCase())));
  }
  if (query.genreIds.length > 0 && query.genreIds.length <= 2) {
    addQualifier("genreIds", t("describe.genre", { genres: names.list(genreNames(query.genreIds, meta, names.lang).map((g) => g.toLowerCase())) }));
  }
  if (query.platforms.length > 0 && query.platforms.length <= 2) {
    addQualifier("platforms", t("describe.onPlatforms", { platforms: names.list(query.platforms.map((p) => names.enumLabel("platform", p))) }));
  }
  if (query.collaboration !== "any") {
    const singleTalent = query.anchorType === "talent" && query.resultType === "people";
    const key =
      query.collaboration === "never_worked"
        ? singleTalent ? "describe.neverWorkedWith" : "describe.neverWorked"
        : singleTalent ? "describe.workedBeforeWith" : "describe.workedBefore";
    addQualifier("collaboration", t(key));
  }
  if (query.differentDivisions) {
    addQualifier("differentDivisions", t("describe.differentDivisions"));
  }
  if (!query.includeExternal) {
    addQualifier("includeExternal", t("describe.inHouseOnly"));
  }
  if (query.periodStart && query.periodEnd) {
    addQualifier("period", t("describe.period", {
      start: formatDate(query.periodStart, names.lang),
      end: formatDate(query.periodEnd, names.lang),
    }));
  }
  if (query.budget != null) {
    addQualifier("budget", t("describe.budget", { budget: formatMoney(query.budget, names.lang) }));
  }

  return {
    text: qualifiers.length ? `${head}, ${qualifiers.join(", ")}` : head,
    covered,
  };
}

export function querySentence(query: Query, names: Names, meta: Meta, t: Translate): string {
  return describeQuery(query, names, meta, t).text;
}
