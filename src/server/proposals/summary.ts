import { formatDate, formatMoney, formatNumber } from "../../i18n/format";
import { isMessageKey, translate } from "../../i18n/translate";
import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";
import type { ProposalValues, TalentField } from "../../shared/proposal";
import type { Change } from "./change";

// The `summary` of a Proposal: one sentence a person can read, written by
// the server from the translation files, in the language of the request.
// It is stored, so it names the records as they were when it was written.

/** The allowed values of a Talent field that have labels in the translation files. */
const ENUM_OF: Partial<Record<TalentField, string>> = {
  type: "talentType",
  reachTrend: "trend",
  energyLevel: "energyLevel",
  energyType: "energyType",
  communicationStyle: "communicationStyle",
};

export function summaryOf(change: Change, data: ActiveData, language: Language): string {
  const t = (key: string, params?: Record<string, string>) => (isMessageKey(key) ? translate(language, key, params) : key);
  const label = (kind: string, value: unknown) => t(`enum.${kind}.${String(value)}`);
  const talentName = (id: unknown) => data.talents.find((talent) => talent.id === id)?.name ?? String(id);
  const divisionName = (id: unknown) => data.divisions.find((d) => d.id === id)?.name ?? String(id);

  /** One value of a Talent field, as a person reads it. */
  const shown = (field: TalentField, value: unknown): string => {
    if (value === null || value === undefined) return t("proposal.value.empty");
    if (typeof value === "boolean") return t(value ? "proposal.value.yes" : "proposal.value.no");
    if (field === "divisionId") return divisionName(value);
    if (field === "fee" && typeof value === "number") return formatMoney(value, language);
    if (typeof value === "number") return formatNumber(value, language);
    const kind = ENUM_OF[field];
    return kind === undefined ? String(value) : label(kind, value);
  };

  // An `add` is described by what it adds, a `remove` by what it takes away.
  const values: ProposalValues = change.after ?? change.before ?? {};
  const key = `proposal.summary.${change.entity}.${change.action}`;
  switch (change.entity) {
    case "unavailability":
      return t(key, {
        name: talentName(values.talentId ?? change.before?.talentId),
        start: formatDate(String(values.availableFrom ?? values.startDate), language),
        end: formatDate(String(values.availableTo ?? values.endDate), language),
      });
    case "talent": {
      if (change.action !== "edit") {
        const type = label("talentType", values.type);
        return t(key, { name: String(values.name), type, division: divisionName(values.divisionId) });
      }
      const changes = Object.keys(values).map((name) => {
        const field = name as TalentField;
        const params = { field: t(`proposal.field.${field}`), before: shown(field, change.before?.[field]), after: shown(field, values[field]) };
        return t("proposal.summary.change", params);
      });
      return t(key, { name: talentName(change.recordId), changes: changes.join("; ") });
    }
    case "project":
      return t(key, { title: String(values.title), type: label("projectType", values.type) });
    case "restriction":
      return t(key, { a: talentName(values.talentAId), b: talentName(values.talentBId) });
  }
}
