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
  if (h.brandId || h.status || h.link || h.from || h.to || (h.types?.length ?? 0) > 1) return null;
  const on = h.types?.length ? " " + t(`describe.on.${h.types[0]}`) : "";
  // Interpret asks for both performing Roles on each side when the question says "sang with".
  const singing = (roles?: readonly string[]) => roles?.length === 2 && roles.includes("lead") && roles.includes("featured");
  if (h.withRoles?.length && !(singing(h.withRoles) && singing(h.roles))) return null;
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

  if (h.projectId && !h.withTalentId && !on) {
    const project = names.title(h.projectId).short;
    if (max === 0 && !h.roles?.length) return t("describe.factsNotAtProject", { project });
    if (max === 0) return null;
    const base = h.roles?.length
      ? t("describe.factsRolesAt", { roles: names.list(h.roles.map((r) => names.enumLabel("role", r))), project })
      : t("describe.factsPeopleAt", { project });
    return countPart ? `${base} ${countPart}` : base;
  }

  if (h.withTalentId && !h.projectId && (!h.roles?.length || singing(h.roles))) {
    const name = names.talent(h.withTalentId);
    if (max === 0) return h.roles?.length ? null : t("describe.factsNotWorkedWith", { name }) + on;
    const base = t(h.roles?.length ? "describe.factsSangWith" : "describe.factsWorkedWith", { name }) + on;
    return countPart ? `${base} ${countPart}` : base;
  }

  return null;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "decembrie 2026" when the period is exactly one calendar month. */
function wholeMonth(start: string, end: string, lang: Names["lang"]): string | null {
  const [year, month] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  if (!start.endsWith("-01") || end !== last) return null;
  return new Intl.DateTimeFormat(lang === "ro" ? "ro-RO" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${start}T00:00:00Z`));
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
    if (pf.kind === "recording") {
      const project = names.title(pf.projectId).short;
      return { text: pf.talentId ? t("recording.subject", { project, name: names.talent(pf.talentId) })
        : t("recording.title", { project }), covered };
    }
    const subjects = names.list([names.talent(pf.talentId), ...(pf.withTalentId ? [names.talent(pf.withTalentId)] : [])]);
    const parts: string[] = [
      pf.withTalentId && (pf.kind === "relationship" || pf.kind === "projects")
        ? t("describe.factsTogether", { names: subjects })
        : t("describe.factsKindWith", { kind: t(`credits.${pf.kind}` as MessageKey), names: subjects }),
    ];
    if (pf.projectId) parts.push(t("describe.factsAtProject", { project: names.title(pf.projectId).short }));
    if (pf.castOnly) parts.push(t("describe.castOnly"));
    if (pf.guestOnly) parts.push(t("describe.guestsOnly"));
    if (pf.from && pf.to) parts.push(t("describe.period", { start: formatDate(pf.from, names.lang), end: formatDate(pf.to, names.lang) }));
    else if (pf.from) parts.push(t("describe.since", { start: formatDate(pf.from, names.lang) }));
    else if (pf.to) parts.push(t("describe.until", { end: formatDate(pf.to, names.lang) }));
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
      head = t(query.condition ? "describe.peopleConditions" : "describe.people");
    }
  } else {
    covered.add("resultType");
    const anchor = query.anchorType === "project" ? names.title(query.anchorId ?? "").short
      : query.anchorType ? anchorLabel(query, meta, names) : "";
    const allNames = anchor
      ? names.list([anchor, ...query.additionalTalentIds.map(names.talent)])
      : "";
    if (query.anchorType) covered.add("anchor");
    if (query.additionalTalentIds.length) covered.add("additionalTalentIds");

    if (query.resultType === "ideas") {
      head = query.additionalTalentIds.length > 0
        ? t("describe.ideaFixed", { names: allNames })
        : query.anchorType === "talent"
          ? t(query.groupSize === 2 ? "describe.ideasWithOne" : "describe.ideasWithTwo", { anchor })
          : t("describe.ideasFor", { n: query.groupSize, anchor });
    } else if (query.resultType === "projects") {
      head = t("describe.projectsFor", { anchor: allNames });
    } else if (query.resultType === "groups" && query.roleSlots.length) {
      covered.add("roleSlots");
      const roles = names.list([...new Set(query.roleSlots)].map((r) => {
        const places = query.roleSlots.filter((other) => other === r).length;
        return (places > 1 ? `${places} × ` : "") + names.enumLabel("role", r).toLowerCase();
      }));
      head = t(!query.anchorType ? "describe.teamOf" : query.anchorType === "talent" ? "describe.teamWith" : "describe.teamFor",
        { n: query.groupSize, anchor, roles });
    } else if (query.resultType === "groups") {
      if (!query.anchorType) {
        head = t("describe.groups", { n: query.groupSize });
      } else if (query.anchorType === "talent") {
        head = t("describe.groupsWith", { n: query.groupSize, anchor });
      } else {
        head = t("describe.groupsFor", { n: query.groupSize, anchor });
      }
    } else if (query.talentTypes.length > 0 && query.talentTypes.length <= 2) {
      // "Cântăreți pentru …", not "Persoane pentru …, cântăreț".
      const types = capital(names.list(query.talentTypes.map((v) => t(`describe.types.${v}` as MessageKey).toLowerCase())));
      head = query.anchorType ? t("describe.typesFor", { types, anchor }) : types;
      covered.add("talentTypes");
    } else if (query.anchorType === "talent" && query.projectType) {
      head = t("describe.partnersFor", { anchor, projectType: t(`describe.projectType.${query.projectType}` as MessageKey) });
      covered.add("projectType");
    } else {
      head = query.anchorType ? t("describe.peopleFor", { anchor }) : t("describe.people");
    }
  }

  if (query.resultType !== "people" && (query.positions.length || query.groupConditions.length)) {
    // The conditions themselves stay in their chip.
    qualifiers.push(t("describe.onConditions"));
  }
  if (query.projectType && !covered.has("projectType")) {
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
  if (query.talentTypes.length > 0 && query.talentTypes.length <= 2 && !covered.has("talentTypes")) {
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
    const month = wholeMonth(query.periodStart, query.periodEnd, names.lang);
    addQualifier("period", month ? t("describe.inMonth", { month }) : t("describe.period", {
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
