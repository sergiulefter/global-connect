/*
  Turns the codes and params returned by the Engine into sentences
  (i18n.md, "Reason, Risk and Unknown sentences"). Ids in params become
  names here, before they reach translate().
*/
import type { Meta } from "@/shared/api";
import type { Opportunity, Reason, Risk, Unknown } from "@/shared/opportunity";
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

/** The sentence of one Reason, as on cards and in the detail panel. */
export function reasonSentence(reason: Reason, opportunity: Opportunity, n: Names): string {
  const t = (key: string, params?: Record<string, string | number>) => translate(n.lang, key as MessageKey, params);
  if (!reason.applicable) return t("reason.notApplicable");
  const groups = opportunity.members.length > 1;
  switch (reason.component) {
    case "audience":
      return t(`reason.audience.${goalKey[reason.params.goal]}`, {
        sharedCount: reason.params.sharedCount,
        totalCount: reason.params.totalCount,
      });
    case "connection": {
      if (groups) {
        return t("reason.connection.groups", {
          directPairs: reason.params.directPairs,
          viaPairs: reason.params.viaPairs,
          unconnectedPairs: reason.params.unconnectedPairs,
        });
      }
      const path = opportunity.connectionPaths[0];
      if (!path || path.distance === null) return t("reason.connection.none");
      if (path.distance === 1) return t("reason.connection.direct", { name: n.talent(path.toId) });
      return t("reason.connection.via", { name: n.talent(path.toId), viaName: n.talent(path.viaTalentId ?? "") });
    }
    case "skills": {
      const matched = reason.params.matchedSkillIds.map(n.skill);
      const missing = reason.params.missingSkillIds.map(n.skill);
      if (matched.length === 0) return t("reason.skills.none", { missingSkills: n.list(missing) });
      if (missing.length === 0) return t("reason.skills.text", { matchedSkills: n.list(matched) });
      return t("reason.skills.missing", { matchedSkills: n.list(matched), missingSkills: n.list(missing) });
    }
    case "roles": {
      const roles = reason.params.matchedRoles;
      if (roles.length === 0) return t("reason.roles.none");
      return t("reason.roles.text", { matchedRoles: n.list(roles.map((r) => n.enumLabel("role", r).toLowerCase())) });
    }
    case "genre":
      return t("reason.genre.text", { sharedCount: reason.params.sharedCount });
    case "experience": {
      const projectType = reason.params.projectType ? n.enumLabel("projectType", reason.params.projectType).toLowerCase() : "";
      if (groups) {
        return t("reason.experience.groups", {
          projectType,
          withExperience: reason.params.withExperience,
          total: reason.params.total,
        });
      }
      return t(reason.params.withExperience > 0 ? "reason.experience.people" : "reason.experience.peopleNone", { projectType });
    }
    case "platform": {
      const shared = reason.params.sharedPlatforms;
      if (shared.length === 0) return t("reason.platform.none");
      return t("reason.platform.text", { sharedPlatforms: n.list(shared.map((x) => n.enumLabel("platform", x))) });
    }
    case "home":
      if (groups) return t("reason.home.groups", { internalCount: reason.params.internalCount, total: reason.params.total });
      return t(reason.params.internalCount > 0 ? "reason.home.internal" : "reason.home.external");
  }
}

export function riskSentence(risk: Risk, n: Names): string {
  switch (risk.code) {
    case "over_budget":
      return translate(n.lang, "risk.over_budget", {
        totalFee: formatMoney(risk.params.totalFee, n.lang),
        budget: formatMoney(risk.params.budget, n.lang),
      });
    case "brand_category_conflict":
      return translate(n.lang, "risk.brand_category_conflict", {
        category: n.category(risk.params.categoryId),
        brands: n.list(risk.params.brandIds.map(n.brand)),
      });
    case "reach_gap":
      return translate(n.lang, "risk.reach_gap", { names: n.list(risk.params.talentIds.map(n.talent)) });
    case "recent_collaboration":
      return translate(n.lang, "risk.recent_collaboration", {
        names: n.list(risk.params.talentIds.map(n.talent)),
        project: n.project(risk.params.projectId),
      });
  }
}

export function unknownSentence(unknown: Unknown, n: Names): string {
  if (unknown.code === "availability_not_checked") return translate(n.lang, "unknown.availability_not_checked");
  return translate(n.lang, `unknown.${unknown.code}`, { name: n.talent(unknown.params.talentId) });
}

/**
 * One or two Project-grounded sentences for an Opportunity Card
 * (docs/02-ui/screens/ask.md, "Why this one"): only from `connection`
 * (Connection Path with Project titles) and `experience` (`examples`).
 * Every sentence names a real Project; otherwise returns the fallback line.
 */
export function cardReasons(opportunity: Opportunity, n: Names): string[] {
  const lines: string[] = [];

  const directPath = opportunity.connectionPaths.find((p) => p.distance === 1 && p.projectIds.length > 0);
  const viaPath = !directPath
    ? opportunity.connectionPaths.find((p) => p.distance === 2 && p.viaTalentId && p.projectIds.length >= 2)
    : undefined;
  const path = directPath ?? viaPath;
  if (path?.distance === 1) {
    lines.push(
      translate(n.lang, "card.pathDirect", {
        a: n.talent(path.fromId),
        b: n.talent(path.toId),
        project: n.project(path.projectIds[0]),
      }),
    );
  } else if (path?.distance === 2 && path.viaTalentId) {
    lines.push(
      translate(n.lang, "card.pathVia", {
        a: n.talent(path.fromId),
        b: n.talent(path.toId),
        via: n.talent(path.viaTalentId),
        projectA: n.project(path.projectIds[0]),
        projectB: n.project(path.projectIds[1]),
      }),
    );
  }

  const exp = opportunity.reasons.find((r) => r.component === "experience");
  if (exp?.component === "experience" && exp.applicable && exp.params.projectType && exp.params.examples?.length) {
    const projectType = n.enumLabel("projectType", exp.params.projectType).toLowerCase();
    const project =
      opportunity.members.length === 1
        ? n.project(exp.params.examples[0].projectId)
        : n.list(
            exp.params.examples.map((ex) =>
              translate(n.lang, "card.expMember", {
                name: n.talent(ex.talentId),
                project: n.project(ex.projectId),
              }),
            ),
          );
    lines.push(translate(n.lang, "card.expPerson", { projectType, project }));
  }

  return lines.length > 0 ? lines : [translate(n.lang, "card.noProjectReason")];
}
