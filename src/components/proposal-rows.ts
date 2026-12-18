import { retainedPeriods } from "@/shared/calendar";
/*
  The "Now" and "Proposed" columns of a Proposal card (screens/edit.md).
  `proposalRows` picks the fields to show; `shownValue` turns one stored
  value into what a person reads: ids become names, enums labels, money
  and dates are formatted. Both are pure, so the card stays simple.
*/
import { formatDate, formatMoney, formatReach } from "@/i18n/format";
import type { Lang, MessageKey } from "@/i18n/messages";
import { translate } from "@/i18n/translate";
import type { Meta } from "@/shared/api";
import { PROPOSAL_FIELDS, type Proposal } from "@/shared/proposal";

export interface ProposalRow {
  field: string;
  before: unknown;
  after: unknown;
  /** True only for an `edit`: the value that the approval would change. */
  changed: boolean;
}

const isEmpty = (value: unknown) =>
  value === null ||
  value === undefined ||
  (Array.isArray(value) && value.length === 0);

/**
 * The fields of `before` and `after`, in the order of data-model.md. An
 * `add` or `remove` leaves out the fields with no value: an unknown value
 * of a record that does not exist yet, or will not exist, says nothing.
 */
export function proposalRows(
  p: Pick<Proposal, "action" | "entity" | "before" | "after">,
): ProposalRow[] {
  const before = p.before ?? {};
  const after = p.after ?? {};
  if (p.entity === "unavailability" && p.action === "edit") {
    return [
      { field: "talentId", before: before.talentId, after: before.talentId, changed: false },
      { field: "blockedDates", before: [before], after: retainedPeriods(p), changed: true },
      { field: "reason", before: before.reason, after: before.reason, changed: false },
    ].filter((row) => row.changed || !isEmpty(row.before));
  }
  return PROPOSAL_FIELDS[p.entity]
    .filter((field) => field in before || field in after)
    .map((field) => ({
      field,
      before: before[field] ?? null,
      after: after[field] ?? null,
      changed:
        p.action === "edit" &&
        JSON.stringify(before[field] ?? null) !==
          JSON.stringify(after[field] ?? null),
    }))
    .filter(
      (row) =>
        p.action === "edit" ||
        !isEmpty(p.action === "add" ? row.after : row.before),
    );
}

export interface ShownValue {
  text: string;
  /** The Division of the Talent or Division named, for its dot (colour means Division). */
  divisionIndex?: number;
}

/** The enum list (`enum.{list}.*`) of a field, by entity. */
function enumListOf(entity: Proposal["entity"], field: string): string | null {
  if (field === "type")
    return entity === "project" ? "projectType" : "talentType";
  if (field === "status") return "projectStatus";
  if (field === "reachTrend") return "trend";
  if (
    field === "energyLevel" ||
    field === "energyType" ||
    field === "communicationStyle"
  )
    return field;
  return null;
}

export function shownValue(
  entity: Proposal["entity"],
  field: string,
  value: unknown,
  meta: Meta,
  lang: Lang,
): ShownValue {
  const t = (key: string) => translate(lang, key as MessageKey);
  if (isEmpty(value)) return { text: t("proposal.value.empty") };
  if (typeof value === "boolean")
    return { text: t(value ? "proposal.value.yes" : "proposal.value.no") };

  const divisionIndexOf = (divisionId: string) =>
    meta.divisions.findIndex((d) => d.id === divisionId);
  const talent = (id: unknown): ShownValue => {
    const found = meta.talents.find((r) => r.id === id);
    return found
      ? { text: found.name, divisionIndex: divisionIndexOf(found.divisionId) }
      : { text: t("edit.value.missing") };
  };

  switch (field) {
    case "talentId":
    case "talentAId":
    case "talentBId":
      return talent(value);
    case "divisionId": {
      const index = divisionIndexOf(String(value));
      return index >= 0
        ? { text: meta.divisions[index].name, divisionIndex: index }
        : { text: t("edit.value.missing") };
    }
    case "parentId":
      return {
        text:
          meta.projects.find((r) => r.id === value)?.title ??
          t("edit.value.missing"),
      };
    case "brandId":
      return {
        text:
          meta.brands.find((r) => r.id === value)?.name ??
          t("edit.value.missing"),
      };
    case "talents":
      return {
        text: (value as { talentId: string; role: string }[])
          .map(
            (m) => `${talent(m.talentId).text} (${t(`enum.role.${m.role}`)})`,
          )
          .join(", "),
      };
    case "blockedDates":
      return { text: (value as { startDate: string; endDate: string }[]).map(({ startDate, endDate }) =>
        [formatDate(startDate, lang), formatDate(endDate, lang)].join(" – ")).join(" / ") };
    case "startDate":
    case "endDate":
      return { text: formatDate(String(value), lang) };
    case "fee":
    case "budget":
      return {
        text:
          typeof value === "number" ? formatMoney(value, lang) : String(value),
      };
    case "reach":
      return {
        text:
          typeof value === "number" ? formatReach(value, lang) : String(value),
      };
  }
  const list = enumListOf(entity, field);
  return { text: list ? t(`enum.${list}.${String(value)}`) : String(value) };
}

/**
 * The Talents and Projects a Proposal touches, as the Globe lights them:
 * the people named in its values, the record it edits or removes, and a
 * Parent Project. A record that is not in Active Data (a Talent still to be
 * added, or one already removed) has no place on the Globe.
 */
export function proposalMembers(p: Pick<Proposal, "entity" | "recordId" | "before" | "after">, meta: Meta): { id: string; name: string }[] {
  const values = { ...(p.before ?? {}), ...(p.after ?? {}) };
  const ids: unknown[] = [p.recordId, values.talentId, values.talentAId, values.talentBId, values.parentId];
  if (Array.isArray(values.talents)) ids.push(...values.talents.map((m: { talentId?: unknown }) => m.talentId));
  const names = new Map<string, string>([
    ...meta.talents.map((r) => [r.id, r.name] as const),
    ...meta.projects.map((r) => [r.id, r.title] as const),
  ]);
  const seen = new Set<string>();
  return ids.flatMap((id) => {
    if (typeof id !== "string" || seen.has(id) || !names.has(id)) return [];
    seen.add(id);
    return [{ id, name: names.get(id)! }];
  });
}
