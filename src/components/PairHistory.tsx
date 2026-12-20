import type { Opportunity } from "@/shared/opportunity";
import { pairKindSchema, type PairHistory } from "@/shared/query";
import type { Labels } from "./condition-labels";
import { CreditList } from "./ProjectFactList";
import { SegmentedControl } from "./SegmentedControl";

export function PairHistoryEditor({ rules, change, t }: Pick<Labels, "t"> & {
  rules?: PairHistory;
  change: (rules?: PairHistory) => void;
}) {
  return (
    <details open={!!rules?.length} className="border-t border-line py-5">
      <summary className="cursor-pointer text-xs font-medium text-text-muted">{t("filters.pairHistory")}</summary>
      <p className="mt-2 text-xs text-text-subtle">{t("pair.help")}</p>
      {pairKindSchema.options.map((kind) => (
        <div key={kind} className="mt-4 grid gap-2">
          <p className="text-sm">{t(`pair.${kind}`)}</p>
          <SegmentedControl className="w-full [&_button]:flex-1 [&_button]:whitespace-normal" label={t(`pair.${kind}`)}
            value={rules?.find((rule) => rule.kind === kind)?.mode ?? "any"}
            options={(["any", "worked_before", "never_worked"] as const).map((value) => ({ value, label: t(`pair.${value}`) }))}
            onChange={(mode) => {
              const next = (rules ?? []).filter((rule) => rule.kind !== kind);
              if (mode !== "any") next.push({ kind, mode });
              change(next.length ? next : undefined);
            }} />
        </div>
      ))}
    </details>
  );
}

export function PairEvidence({ evidence, names, t }: Pick<Labels, "t" | "names"> & {
  evidence: NonNullable<Opportunity["pairEvidence"]>;
}) {
  return <div className="mt-2 grid gap-3">
    {evidence.map(({ kind, credits }) => <div key={kind} className="grid gap-2">
      <p className="text-sm font-medium">{t(`pair.${kind}`)}</p>
      {credits.length ? <CreditList full rows={credits} names={names} t={t} />
        : <p className="text-xs text-text-muted">{t("pair.absent")}</p>}
    </div>)}
    <p className="text-xs text-text-subtle">{t("pair.score")}</p>
  </div>;
}
