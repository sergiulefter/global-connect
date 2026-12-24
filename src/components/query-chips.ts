/*
  Filter Chips (query-spec.md, "In the interface"): one chip for every field
  whose value differs from its default. The Anchor and the Result Type always
  show when an Anchor is set. Removing a chip resets that field.
*/
import { constraintLabel } from "./PitchRequests";
import { conditionCount, conditionLabel, metLabel } from "./condition-labels";
import type { Translate } from "@/app/providers";
import { formatDate, formatMoney } from "@/i18n/format";
import { shortList } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import { defaultQuery, type Meta } from "@/shared/api";
import type { Query } from "@/shared/query";

export type ChipField =
  | "intent" | "simultaneous" | "condition" | "positions" | "groupConditions" | "roleSlots" | "profile" | "connectionPreference" | "unverified"
  | "additionalTalentIds" | "nonMusic" | "ideaConstraints"
  | "anchor"
  | "resultType"
  | "period"
  | "goal"
  | "collaboration" | "pairHistory"
  | "differentDivisions"
  | "includeExternal"
  | "talentTypes"
  | "divisionIds"
  | "genreIds"
  | "audienceSegmentIds"
  | "skillIds"
  | "roles"
  | "platforms"
  | "energyLevels"
  | "communicationStyles"
  | "projectType"
  | "budget"
  | "excludeTalentIds";

/** A single condition is written out on its chip when it fits. */
const CHIP_MAX = 40;

export interface Chip {
  field: ChipField;
  label: string;
  value: string;
  removable: boolean;
}

export function anchorLabel(query: Query, meta: Meta, names: Names): string {
  const id = query.anchorId ?? "";
  switch (query.anchorType) {
    case "talent":
      return names.talent(id);
    case "project":
      return names.project(id);
    case "brand":
      return names.brand(id);
    case "genre": {
      const g = meta.genres.find((x) => x.id === id);
      return g ? (names.lang === "ro" ? g.nameRo : g.nameEn) : id;
    }
    case "segment":
      return names.segment(id);
    default:
      return "";
  }
}

export function resultTypeLabel(query: Query, t: Translate): string {
  if (query.resultType === "ideas") return t("ask.ideas", { n: query.groupSize });
  if (query.resultType === "projects") return t("enum.resultType.projects");
  return query.resultType === "people" ? t("ask.resultPeople") : t("ask.resultGroup", { n: query.groupSize });
}

export function chipsFor(query: Query, meta: Meta, names: Names, t: Translate): Chip[] {
  const d = defaultQuery(query.anchorType, query.anchorId);
  if (query.resultType === "projects") d.goal = "similar_audience";
  const chips: Chip[] = [];
  const add = (field: ChipField, value: string, removable = true) =>
    chips.push({ field, label: t(`filters.${field}`), value, removable });
  const list = (values: string[], label: (v: string) => string) => shortList(values.map(label), names);
  const local = (rows: { id: string; nameRo: string; nameEn: string }[]) => (id: string) => {
    const r = rows.find((x) => x.id === id);
    return r ? (names.lang === "ro" ? r.nameRo : r.nameEn) : id;
  };

  if (query.projectFacts) {
    add("intent", t(`credits.${query.projectFacts.kind}`));
    return chips;
  }
  const phrase = (text: string, count: number) => count === 1 && text.length <= CHIP_MAX ? text : String(count);
  if (query.intent === "facts") add("intent", t("history.facts"));
  if (query.condition) {
    const c = query.condition;
    const value = phrase(conditionLabel(c, { t, names, meta }), conditionCount(c));
    add("condition", "and" in c && c.sameProject ? t("history.same") : value);
  }
  if (query.unverified.length) add("unverified", shortList(query.unverified, names));
  if (query.positions.length) add("positions", phrase(conditionLabel(query.positions[0], { t, names, meta }), query.positions.length));
  if (query.groupConditions.length) {
    const [rule] = query.groupConditions;
    add("groupConditions", phrase(`${t(`groupRules.${rule.operator}`).toLowerCase()} ${rule.count} ${metLabel(rule.condition, { t, names, meta })}`,
      query.groupConditions.length));
  }
  if (query.simultaneous) add("simultaneous", t("filters.yes"));
  if (query.roleSlots.length) add("roleSlots", list(query.roleSlots, (v) => names.enumLabel("role", v)));
  if (query.pairHistory) add("pairHistory", String(query.pairHistory.length));
  if (query.connectionPreference !== "auto") add("connectionPreference", t(`preference.${query.connectionPreference}`));
  if (query.profile !== "auto") add("profile", t(`history.${query.profile}`));
  if (query.anchorType) add("anchor", anchorLabel(query, meta, names));
  if (query.nonMusic) add("nonMusic", t("filters.yes"));
  if (query.ideaConstraints?.length) add("ideaConstraints", shortList(query.ideaConstraints.map((c) => constraintLabel(c, t)), names));
  if (query.additionalTalentIds.length) add("additionalTalentIds", list(query.additionalTalentIds, names.talent));
  if (query.intent === "rank" && (query.anchorType || query.resultType !== d.resultType || query.groupSize !== d.groupSize))
    add("resultType", resultTypeLabel(query, t), query.resultType !== d.resultType || query.groupSize !== d.groupSize);
  if (query.periodStart && query.periodEnd)
    add("period", `${formatDate(query.periodStart, names.lang)} – ${formatDate(query.periodEnd, names.lang)}`);
  if (query.goal !== d.goal) add("goal", names.enumLabel("goal", query.goal));
  if (query.collaboration !== d.collaboration) add("collaboration", names.enumLabel("collaboration", query.collaboration));
  if (query.differentDivisions) add("differentDivisions", t("filters.yes"));
  if (!query.includeExternal) add("includeExternal", t("filters.no"));
  if (query.talentTypes.length) add("talentTypes", list(query.talentTypes, (v) => names.enumLabel("talentType", v)));
  if (query.divisionIds.length)
    add("divisionIds", list(query.divisionIds, (v) => meta.divisions.find((x) => x.id === v)?.name ?? v));
  if (query.genreIds.length) add("genreIds", list(query.genreIds, local(meta.genres)));
  if (query.audienceSegmentIds.length) add("audienceSegmentIds", list(query.audienceSegmentIds, names.segment));
  if (query.skillIds.length) add("skillIds", list(query.skillIds, names.skill));
  if (query.roles.length) add("roles", list(query.roles, (v) => names.enumLabel("role", v)));
  if (query.platforms.length) add("platforms", list(query.platforms, (v) => names.enumLabel("platform", v)));
  if (query.energyLevels.length) add("energyLevels", list(query.energyLevels, (v) => names.enumLabel("energyLevel", v)));
  if (query.communicationStyles.length)
    add("communicationStyles", list(query.communicationStyles, (v) => names.enumLabel("communicationStyle", v)));
  if (query.projectType) add("projectType", names.enumLabel("projectType", query.projectType));
  if (query.budget != null) add("budget", formatMoney(query.budget, names.lang));
  if (query.excludeTalentIds.length) add("excludeTalentIds", list(query.excludeTalentIds, names.talent));
  return chips;
}

/** The Query with one field back at its default. Removing the Anchor resets Result Type and goal (rule 9). */
export function resetField(query: Query, field: ChipField): Query {
  if (field === "intent" && query.projectFacts) return defaultQuery();
  if (field === "anchor") {
    const d = defaultQuery(null, null);
    return { ...query, simultaneous: false, anchorType: null, anchorId: null, additionalTalentIds: [], nonMusic: undefined, ideaConstraints: undefined, positions: [], roleSlots: [], groupConditions: [], resultType: d.resultType, goal: d.goal };
  }
  const d = defaultQuery(query.anchorType, query.anchorId);
  switch (field) {
    case "goal":
      return { ...query, goal: query.resultType === "projects" ? "similar_audience" : d.goal };
    case "resultType":
      return { ...query, simultaneous: query.anchorType === "project" && query.simultaneous, additionalTalentIds: [], nonMusic: undefined, ideaConstraints: undefined, positions: [], roleSlots: [], groupConditions: [], resultType: d.resultType, goal: query.resultType === "projects" ? d.goal : query.goal, groupSize: d.groupSize };
    case "additionalTalentIds":
      return { ...query, additionalTalentIds: [], nonMusic: undefined, ideaConstraints: undefined };
    case "period":
      return { ...query, periodStart: null, periodEnd: null };
    default:
      return { ...query, [field]: d[field] };
  }
}
