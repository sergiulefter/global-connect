import type { GroupCondition } from "@/shared/condition";
import type { Opportunity } from "@/shared/opportunity";
import { groupConditionLabel, type Labels } from "./condition-labels";

export function GroupEvidence({ rules, evidence, labels }: {
  rules: GroupCondition[]; evidence: Opportunity["groupEvidence"]; labels: Labels;
}) {
  if (!evidence?.length) return null;
  const { t, names } = labels;
  return (
    <ul className="mt-2 grid gap-2 text-xs text-text-muted">
      {rules.map((rule, i) => {
        const { talentIds, unknownIds } = evidence[i];
        return (
          <li key={i} className="min-w-0 break-words border-l border-line-strong pl-2">
            <span>{groupConditionLabel(rule, labels)}</span>
            <span className="block font-medium text-text">{talentIds.length
              ? names.list(talentIds.map(names.talent)) : t("groupRules.none")}</span>
            {unknownIds.length > 0 && <span>{t("groupRules.unknown", { names: names.list(unknownIds.map(names.talent)) })}</span>}
          </li>
        );
      })}
    </ul>
  );
}
