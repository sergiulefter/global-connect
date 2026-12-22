import { formatDate } from "@/i18n/format";
import { Switch } from "./Switch";
import { TextInput } from "./TextInput";
import type { Opportunity } from "@/shared/opportunity";
import { pairKindSchema, type PairHistory, type PairPeriod } from "@/shared/query";
import type { Labels } from "./condition-labels";
import { CreditList } from "./ProjectFactList";
import { SegmentedControl } from "./SegmentedControl";

function PeriodEditor({ rule, update, t }: Pick<Labels, "t"> & {
  rule: PairHistory[number];
  update: (period?: PairPeriod) => void;
}) {
  const { period } = rule;
  return <>
    <div className="grid grid-cols-2 gap-2">
      {(["from", "to"] as const).map(field => (
        <TextInput key={field} type="date" label={t(`filters.${field}`)} value={period?.[field] ?? ""}
          onChange={event => {
            const next = { ...period, [field]: event.target.value || undefined };
            update(next.from || next.to ? next : undefined);
          }} />
      ))}
    </div>
    {period?.from && period.to && period.from > period.to &&
      <p role="alert" className="text-sm">{t("credits.badDates")}</p>}
    {period && rule.mode === "worked_before" &&
      <Switch label={t("pair.only")} checked={!!period.only} onChange={only => update({ ...period, only: only || undefined })} />}
  </>;
}

export function PairHistoryEditor({ rules, change, t }: Pick<Labels, "t"> & {
  rules?: PairHistory;
  change: (rules?: PairHistory) => void;
}) {
  return (
    <details open={!!rules?.length} className="border-t border-line py-5">
      <summary className="cursor-pointer text-xs font-medium text-text-muted">{t("filters.pairHistory")}</summary>
      <p className="mt-2 text-xs text-text-subtle">{t("pair.help")}</p>
      {pairKindSchema.options.map((kind) => {
        const rule = rules?.find(r => r.kind === kind);
        const update = (mode: PairHistory[number]["mode"] | "any", period?: PairPeriod) => {
          const next = (rules ?? []).filter(r => r.kind !== kind);
          if (mode !== "any") next.push({ kind, mode, ...(period && { period }) });
          change(next.length ? next : undefined);
        };
        return <fieldset key={kind} className="mt-4 grid min-w-0 gap-2">
          <legend className="mb-2 text-sm">{t(`pair.${kind}`)}</legend>
          <SegmentedControl className="w-full [&_button]:flex-1 [&_button]:whitespace-normal" label={t(`pair.${kind}`)}
            value={rule?.mode ?? "any"}
            options={(["any", "worked_before", "never_worked"] as const).map((value) => ({ value, label: t(`pair.${value}`) }))}
            onChange={(mode) => {
              const period = rule?.period;
              update(mode, period && mode === "never_worked" ? { from: period.from, to: period.to } : period);
            }} />
          {rule && <PeriodEditor rule={rule} update={period => update(rule.mode, period)} t={t} />}
        </fieldset>;
      })}
    </details>
  );
}

export function PairEvidence({ evidence, names, t }: Pick<Labels, "t" | "names"> & {
  evidence: NonNullable<Opportunity["pairEvidence"]>;
}) {
  return <div className="mt-2 grid gap-3">
    {evidence.map(({ kind, period, credits }) => <div key={kind} className="grid gap-2">
      <p className="text-sm font-medium">{t(`pair.${kind}`)}</p>
      {period && <p className="text-xs text-text-muted">{[
        period.only && t("pair.only"),
        period.from && t("history.phrase.since", { date: formatDate(period.from, names.lang) }),
        period.to && t("history.phrase.until", { date: formatDate(period.to, names.lang) }),
      ].filter(Boolean).join(" ")}</p>}
      {period && credits.some(c => c.type === "video_series") &&
        <p className="text-xs text-text-subtle">{t("pair.series")}</p>}
      {credits.length ? <CreditList full rows={credits} names={names} t={t} />
        : <p className="text-xs text-text-muted">{t(period ? "pair.absentPeriod" : "pair.absent")}</p>}
    </div>)}
    <p className="text-xs text-text-subtle">{t("pair.score")}</p>
  </div>;
}
