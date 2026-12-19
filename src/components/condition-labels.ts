import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import type { Meta } from "@/shared/api";
import { fields, type Condition, type Field, type GroupCondition } from "@/shared/condition";

export type Labels = { t: Translate; names: Names; meta: Meta };

export function options(field: Field, { names, meta, t }: Labels): [string, string][] {
  switch (field) {
    case "divisionIds": return meta.divisions.map((d) => [d.id, d.name]);
    case "talentId": return meta.talents.map((r) => [r.id, r.name]);
    case "genreIds": return meta.genres.map((r) => [r.id, names.lang === "ro" ? r.nameRo : r.nameEn]);
    case "audienceSegmentIds": return meta.audienceSegments.map((r) => [r.id, names.segment(r.id)]);
    case "skillIds": return meta.skills.map((r) => [r.id, names.skill(r.id)]);
    case "gender": return fields.gender.options.map((v) => [v, names.enumLabel("gender", v)]);
    case "external": return [["yes", t("filters.yes")], ["no", t("filters.no")]];
    default: return fields[field].options.map((v) => [v, names.enumLabel(field.slice(0, -1), v)]);
  }
}

export function conditionLabel(c: Condition, labels: Labels): string {
  const { t, names } = labels;
  const describe = (child: Condition) => conditionLabel(child, labels);
  if ("and" in c || "or" in c) {
    const join = "and" in c ? t("history.andJoin") : t("history.orJoin");
    return "(" + ("and" in c ? c.and : c.or).map(describe).join(" " + join + " ") + ")";
  }
  if ("not" in c) return t("history.not") + " (" + describe(c.not) + ")";
  if ("field" in c) {
    const label = options(c.field, labels).find(([v]) => v === c.value)?.[1];
    if (c.field === "talentId") return label ?? c.value;
    return t(`filters.${c.field}`) + " · " + (label ?? c.value);
  }
  const h = c.history;
  const roles = (values?: string[]) => values?.map((v) => names.enumLabel("role", v)).join(" / ");
  return [
    h.projectId && names.project(h.projectId), h.projectId && t(`history.${h.scope ?? "tree"}`),
    h.types?.map((v) => names.enumLabel("projectType", v)).join(" / "),
    h.brandId && names.brand(h.brandId), roles(h.roles), h.withTalentId && names.talent(h.withTalentId),
    roles(h.withRoles), h.status && names.enumLabel("projectStatus", h.status), h.link && t(`history.${h.link}`),
    h.from && t("filters.from") + " " + h.from, h.to && t("filters.to") + " " + h.to,
    t("history.projects") + " " + (h.min !== undefined && h.min === h.max ? "= " + h.min :
      [h.min !== undefined || h.max === undefined ? "≥ " + (h.min ?? 1) : "", h.max !== undefined ? "≤ " + h.max : ""].filter(Boolean).join(" ")),
  ].filter(Boolean).join(" · ");
}

export function groupConditionLabel(rule: GroupCondition, labels: Labels) {
  return labels.t(`groupRules.${rule.operator}`) + " " + rule.count + " · " + conditionLabel(rule.condition, labels);
}
