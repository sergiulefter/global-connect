import { groupOperators, maxGroupConditions, type GroupCondition } from "@/shared/condition";
import { Choice, ConditionEditor } from "./ConditionEditor";
import type { Labels } from "./condition-labels";

export function GroupConditionEditor({ labels, rules, size, change }: {
  labels: Labels; rules: GroupCondition[]; size: number; change: (rules: GroupCondition[]) => void;
}) {
  const { t } = labels;
  const counts = Array.from({ length: size + 1 }, (_, i): [string, string] => [String(i), String(i)]);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <p className="text-xs text-text-subtle">{t("groupRules.help")}</p>
      {rules.map((rule, i) => {
        const update = (patch: Partial<GroupCondition>) =>
          change(rules.map((r, j) => i === j ? { ...r, ...patch } : r));
        const remove = () => change(rules.filter((_, j) => i !== j));
        return (
          <div className="grid min-w-0 grid-cols-1 gap-3 rounded-control border border-line p-3" key={i}>
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <Choice label={t("groupRules.operator")} items={groupOperators.map((op) => [op, t(`groupRules.${op}`)])}
                value={rule.operator} change={(op) => update({ operator: op as GroupCondition["operator"] })} />
              <Choice label={t("groupRules.count")} items={counts} value={String(rule.count)}
                change={(count) => update({ count: Number(count) })} />
            </div>
            <ConditionEditor node={rule.condition} labels={labels}
              change={(condition) => condition ? update({ condition }) : remove()} />
          </div>
        );
      })}
      {rules.length < maxGroupConditions && <ConditionEditor section="groupRules" node={null} labels={labels}
        change={(condition) => condition && change([...rules, { operator: "at_least", count: 1, condition }])} />}
    </div>
  );
}
