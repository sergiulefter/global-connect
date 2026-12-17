import type { Condition } from "@/shared/condition";
import type { PositionIssue } from "@/shared/opportunity";
import { openPlaces, type Query } from "@/shared/query";
import { Button } from "./Button";
import { ConditionEditor } from "./ConditionEditor";
import { conditionLabel, groupConditionLabel, type Labels } from "./condition-labels";

function rolePositions(query: Query): Condition[] {
  return query.roleSlots.map((value) => ({ field: "roles", value }));
}

export function PositionEditor({ labels, query, change }: {
  labels: Labels; query: Query; change: (positions: Condition[]) => void;
}) {
  const { t } = labels;
  const { positions } = query;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <p className="text-xs text-text-subtle">{t("positions.help")}</p>
      {positions.map((node, i) => (
        <div className="grid min-w-0 grid-cols-1 gap-3 rounded-control border border-line p-3" key={i}>
          <p className="text-sm font-medium">{t("positions.label", { n: i + 1 })}</p>
          <ConditionEditor labels={labels} node={node}
            change={(next) => change(positions.flatMap((c, j) => i !== j ? [c] : next ? [next] : []))} />
        </div>
      ))}
      {query.roleSlots.length ? (
        <Button size="sm" onClick={() => change(rolePositions(query))}>{t("positions.customize")}</Button>
      ) : positions.length < openPlaces(query) && (
        <ConditionEditor section="positions" labels={labels} node={null} change={(next) => next && change([...positions, next])} />
      )}
    </div>
  );
}

export function PositionEvidence({ positions, ids, labels }: {
  positions: Condition[]; ids?: string[]; labels: Labels;
}) {
  if (!ids?.length) return null;
  return (
    <ol className="mt-2 grid gap-2 text-xs text-text-muted">
      {positions.map((node, i) => (
        <li key={i} className="min-w-0 break-words border-l border-line-strong pl-2">
          <span className="block font-medium text-text">{labels.t("positions.label", { n: i + 1 })} · {labels.names.talent(ids[i])}</span>
          {conditionLabel(node, labels)}
        </li>
      ))}
    </ol>
  );
}

export function PositionShortage({ labels, query, issue, edit }: {
  labels: Labels; query: Query; issue: PositionIssue; edit: () => void;
}) {
  const { t } = labels;
  const positions = query.positions.length ? query.positions : rolePositions(query);
  const groupFilter = issue.reason === "combination" && (
    query.groupConditions.length ? groupConditionLabel(query.groupConditions[0], labels) :
    query.collaboration !== "any" ? t("filters.collaboration") :
    query.differentDivisions ? t("filters.differentDivisions") : null
  );
  const position = issue.suggestion?.position ?? issue.blocked[0] ??
    (issue.reason === "combination" && !groupFilter ? issue.counts.indexOf(Math.min(...issue.counts)) : undefined);
  const node = positions[position];
  const relax = node && issue.suggestion && "and" in node ? node.and[issue.suggestion.criterion] : node;
  return (
    <div className="mt-5 grid gap-4 rounded-control border border-line p-4 text-sm">
      <p className="font-medium">{t(`positions.${issue.reason}`)}</p>
      <ol className="grid gap-3">
        {positions.map((c, i) => (
          <li key={i} className="grid gap-1 border-l border-line-strong pl-3">
            <span className="font-medium">{t("positions.label", { n: i + 1 })}
              {issue.blocked.includes(i) && <span className="ml-2 text-xs text-text-muted">· {t("positions.blocked")}</span>}
            </span>
            <span>{conditionLabel(c, labels)}</span>
            <span className="text-xs text-text-muted">{t("positions.count", { count: issue.counts[i] })}</span>
          </li>
        ))}
      </ol>
      {groupFilter && <p>{t("positions.relaxGroup", { criterion: groupFilter })}</p>}
      {relax && <p>{t("positions.relax", { n: position + 1, criterion: conditionLabel(relax, labels) })}</p>}
      <Button onClick={edit}>{t("ask.filters")}</Button>
    </div>
  );
}
