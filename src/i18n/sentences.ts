/*
  Turns the codes and params returned by the Engine into sentences
  (i18n.md, "Reason, Risk and Unknown sentences"). Ids in params become
  names here, before they reach translate().
*/
import type { Meta, Opportunity, Reason, Risk, Unknown } from "@/app/ask-fixture";
import { formatMoney } from "./format";
import type { Lang, MessageKey } from "./messages";
import { translate } from "./translate";

export interface Names {
  lang: Lang;
  talent: (id: string) => string;
  project: (id: string) => string;
  brand: (id: string) => string;
  category: (id: string) => string;
  skill: (id: string) => string;
  segment: (id: string) => string;
  list: (items: string[]) => string;
  enumLabel: (name: string, value: string) => string;
}

export function makeNames(meta: Meta, lang: Lang): Names {
  const byId = <T extends { id: string }>(rows: T[], pick: (r: T) => string) => {
    const m = new Map(rows.map((r) => [r.id, pick(r)]));
    return (id: string) => m.get(id) ?? id;
  };
  const local = (r: { nameRo: string; nameEn: string }) => (lang === "ro" ? r.nameRo : r.nameEn);
  const listFormat = new Intl.ListFormat(lang, { style: "long", type: "conjunction" });
  return {
    lang,
    talent: byId(meta.talents, (r) => r.name),
    project: byId(meta.projects, (r) => r.title),
    brand: byId(meta.brands, (r) => r.name),
    category: byId(meta.brandCategories, local),
    skill: byId(meta.skills, local),
    segment: byId(meta.audienceSegments, local),
    list: (items) => listFormat.format(items),
    enumLabel: (name, value) => translate(lang, `enum.${name}.${value}` as MessageKey, {}),
  };
}

const goalKey = { similar_audience: "similarAudience", new_audience: "newAudience", balanced: "balanced" } as const;
const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** The sentence of one Reason, as on cards and in the detail panel. */
export function reasonSentence(reason: Reason, opportunity: Opportunity, n: Names): string {
  const t = (key: string, params?: Record<string, string | number>) => translate(n.lang, key as MessageKey, params);
  if (!reason.applicable) return t("reason.notApplicable");
  const p = reason.params;
  const groups = opportunity.members.length > 1;
  switch (reason.component) {
    case "audience":
      return t(`reason.audience.${goalKey[p.goal as keyof typeof goalKey] ?? "balanced"}`, {
        sharedCount: num(p.sharedCount),
        totalCount: num(p.totalCount),
      });
    case "connection": {
      if (groups) return t("reason.connection.groups", { directPairs: num(p.directPairs), viaPairs: num(p.viaPairs), unconnectedPairs: num(p.unconnectedPairs) });
      const path = opportunity.connectionPaths[0];
      if (!path || path.distance === null) return t("reason.connection.none");
      if (path.distance === 1) return t("reason.connection.direct", { name: n.talent(path.toId) });
      return t("reason.connection.via", { name: n.talent(path.toId), viaName: n.talent(path.viaTalentId ?? "") });
    }
    case "skills": {
      const matched = ids(p.matchedSkillIds).map(n.skill);
      const missing = ids(p.missingSkillIds).map(n.skill);
      if (matched.length === 0) return t("reason.skills.none", { missingSkills: n.list(missing) });
      if (missing.length === 0) return t("reason.skills.text", { matchedSkills: n.list(matched) });
      return t("reason.skills.missing", { matchedSkills: n.list(matched), missingSkills: n.list(missing) });
    }
    case "roles": {
      const roles = ids(p.matchedRoles);
      if (roles.length === 0) return t("reason.roles.none");
      return t("reason.roles.text", { matchedRoles: n.list(roles.map((r) => n.enumLabel("role", r).toLowerCase())) });
    }
    case "genre":
      return t("reason.genre.text", { sharedCount: num(p.sharedCount) });
    case "experience": {
      const projectType = n.enumLabel("projectType", String(p.projectType)).toLowerCase();
      if (groups) return t("reason.experience.groups", { projectType, withExperience: num(p.withExperience), total: num(p.total) });
      return t(num(p.withExperience) > 0 ? "reason.experience.people" : "reason.experience.peopleNone", { projectType });
    }
    case "platform": {
      const shared = ids(p.sharedPlatforms);
      if (shared.length === 0) return t("reason.platform.none");
      return t("reason.platform.text", { sharedPlatforms: n.list(shared.map((x) => n.enumLabel("platform", x))) });
    }
    case "home":
      if (groups) return t("reason.home.groups", { internalCount: num(p.internalCount), total: num(p.total) });
      return t(num(p.internalCount) > 0 ? "reason.home.internal" : "reason.home.external");
  }
}

export function riskSentence(risk: Risk, n: Names): string {
  const p = risk.params;
  const names = n.list(ids(p.talentIds).map(n.talent));
  switch (risk.code) {
    case "over_budget":
      return translate(n.lang, "risk.over_budget", { totalFee: formatMoney(num(p.totalFee), n.lang), budget: formatMoney(num(p.budget), n.lang) });
    case "brand_category_conflict":
      return translate(n.lang, "risk.brand_category_conflict", { category: n.category(String(p.categoryId)), brands: n.list(ids(p.brandIds).map(n.brand)) });
    case "reach_gap":
      return translate(n.lang, "risk.reach_gap", { names });
    case "recent_collaboration":
      return translate(n.lang, "risk.recent_collaboration", { names, project: n.project(String(p.projectId)) });
  }
}

export function unknownSentence(unknown: Unknown, n: Names): string {
  if (unknown.code === "availability_not_checked") return translate(n.lang, "unknown.availability_not_checked");
  return translate(n.lang, `unknown.${unknown.code}`, { name: n.talent(unknown.params.talentId ?? "") });
}
