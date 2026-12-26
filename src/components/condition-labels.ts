import type { Translate } from "@/app/providers";
import { formatDate } from "@/i18n/format";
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

/** A condition as words: "Platformă: TikTok", "cel puțin 3 proiecte la „NIBIRU”, ca invitat". */
export function conditionLabel(c: Condition, labels: Labels): string {
  const { t } = labels;
  if ("and" in c || "or" in c) {
    const parts = "and" in c ? c.and : c.or;
    const join = " " + t("and" in c ? "history.andJoin" : "history.orJoin") + " ";
    // Brackets only around a group inside another one.
    const text = parts.map((child) => "and" in child || "or" in child ? "(" + conditionLabel(child, labels) + ")" : conditionLabel(child, labels)).join(join);
    return "and" in c && c.sameProject ? t("history.same") + " · " + text : text;
  }
  if ("not" in c) return t("history.phrase.not", { text: conditionLabel(c.not, labels) });
  if ("field" in c) {
    const label = options(c.field, labels).find(([v]) => v === c.value)?.[1] ?? c.value;
    return c.field === "talentId" ? label : t(`filters.${c.field}`) + ": " + label;
  }
  return historyPhrase(c.history, labels);
}

/**
 * What a person met, short enough for a card: "la „NIBIRU”, ca invitat". The
 * history is the proof to show; without one, the values asked for.
 */
export function metLabel(c: Condition, labels: Labels): string {
  const parts = "and" in c ? c.and : [c];
  const history = parts.filter((part) => "history" in part);
  if (history.length) return history.map((part) => historyPhrase(part.history, labels, true)).join(", ");
  return parts.map((part) => "field" in part ? options(part.field, labels).find(([v]) => v === part.value)?.[1].toLowerCase() ?? part.value
    : conditionLabel(part, labels)).join(", ");
}

function historyPhrase(h: Extract<Condition, { history: unknown }>["history"], { t, names }: Labels, met = false): string {
  const either = (name: string, values: readonly string[]) =>
    values.map((v) => names.enumLabel(name, v).toLowerCase()).join(" " + t("history.orJoin") + " ");
  const { min, max } = h;
  const unit = h.countBy ? "partners" : "history";
  const count = max === 0 ? t(`${unit}.phrase.none`)
    : min !== undefined && min === max ? t(`${unit}.phrase.exact`, { n: min })
    : min !== undefined && max !== undefined ? t(`${unit}.phrase.range`, { min, max })
    : max !== undefined ? t(`${unit}.phrase.max`, { n: max })
    : (min ?? 1) > 1 ? t(`${unit}.phrase.min`, { n: min! }) : t(`${unit}.phrase.one`);
  const place = h.projectId ? " " + t("history.phrase.at", { project: names.title(h.projectId).short }) : "";
  return [
    met && place && max === undefined && (min ?? 1) <= 1 ? place.trim() : count + place,
    h.projectId && h.scope && h.scope !== "tree" && t(`history.${h.scope}`).toLowerCase(),
    h.types?.length && either("projectType", h.types),
    h.brandId && names.brand(h.brandId),
    h.roles?.length && t("history.phrase.as", { roles: either("role", h.roles) }),
    h.withTalentId && (h.withRoles?.length
      ? t("history.phrase.withRole", { name: names.talent(h.withTalentId), roles: either("role", h.withRoles) })
      : t("history.phrase.with", { name: names.talent(h.withTalentId) })),
    h.status && names.enumLabel("projectStatus", h.status).toLowerCase(),
    h.link && t(`history.${h.link}`).toLowerCase(),
    h.from && t("history.phrase.since", { date: formatDate(h.from, names.lang) }),
    h.to && t("history.phrase.until", { date: formatDate(h.to, names.lang) }),
  ].filter(Boolean).join(", ");
}

export function groupConditionLabel(rule: GroupCondition, labels: Labels) {
  return labels.t("groupRules.phrase", {
    operator: labels.t(`groupRules.${rule.operator}`), n: rule.count, text: conditionLabel(rule.condition, labels),
  });
}

/** How many separate conditions a tree holds, for its Filter Chip. */
export function conditionCount(c: Condition): number {
  if ("and" in c || "or" in c) return ("and" in c ? c.and : c.or).reduce((n, child) => n + conditionCount(child), 0);
  return "not" in c ? conditionCount(c.not) : 1;
}
