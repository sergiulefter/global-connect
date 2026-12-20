"use client";

import { TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { ResultRow } from "./ResultRow";
import type { Meta } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Translate } from "@/app/providers";
import { formatReach } from "@/i18n/format";
import { memberWords, opportunityName, placementLine, type CardText } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import { Badge } from "./Badge";
import { divisionVar } from "./division";

export function TalentUnit({ talent, meta, names, t, word }: {
  talent: Meta["talents"][number]; meta: Meta; names: Names; t: Translate;
  /** The Role of the Talent in this answer; by default the Talent type. */
  word?: string;
}) {
  const index = divisionIndexOf(meta, talent.divisionId);
  const divisionName = meta.divisions[index]?.name;
  return (
    <span className="inline-flex max-w-full min-w-0 items-baseline gap-1.5 overflow-hidden whitespace-nowrap">
      <span
        aria-label={divisionName}
        title={divisionName}
        className="size-2 shrink-0 self-center rounded-full"
        style={{ background: divisionVar(index) }}
      />
      <span className="max-w-full shrink-0 truncate text-base font-semibold">{talent.name}</span>
      <span className="min-w-0 truncate text-xs font-normal text-text-muted">{word ?? names.enumLabel("talentType", talent.type)}</span>
      {talent.isExternal && (
        <span className="self-center">
          <Badge>{t("card.external")}</Badge>
        </span>
      )}
    </span>
  );
}

export function divisionIndexOf(meta: Meta, divisionId: string): number {
  return meta.divisions.findIndex((d) => d.id === divisionId);
}

/** Type and status of a Project, then who would do what in it. */
export function ProjectLine({ o, names }: { o: Opportunity; names: Names }) {
  const p = o.project;
  if (!p) return null;
  const roles = placementLine(o, names);
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-subtle">
      <span>{names.enumLabel("projectType", p.type)} · {names.enumLabel("projectStatus", p.status)}</span>
      {roles && <span>{roles}</span>}
    </p>
  );
}

/** Who: one unit per member. A unit never breaks; units wrap whole. Then the total Reach and the possible Role. */
function Who({ o, fits, meta, t, names }: { o: Opportunity; fits: string | null; meta: Meta; t: Translate; names: Names }) {
  if (o.project) {
    const { short, rest } = names.title(o.project.id);
    return <>
      <p className="text-base font-semibold">{short}</p>
      {rest && <p className="truncate text-xs text-text-muted" title={rest}>{rest}</p>}
      <ProjectLine o={o} names={names} />
    </>;
  }
  const known = o.members.filter((m) => m.reach != null);
  const reach = known.reduce((sum, m) => sum + (m.reach ?? 0), 0);
  const trend = o.members.length === 1 ? o.members[0].reachTrend : null;
  const Trend = trend === "rising" ? TrendingUp : trend === "falling" ? TrendingDown : null;
  return <>
    <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      {memberWords(o, names).map(({ member, word }) => (
        <TalentUnit key={member.id} talent={member} word={word} meta={meta} t={t} names={names} />
      ))}
    </span>
    {(known.length > 0 || fits) && (
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-subtle">
        {known.length > 0 && (
          <span className="tabular inline-flex items-center gap-1">
            {t(o.members.length > 1 ? "card.reachTotal" : "card.reach", { reach: formatReach(reach, names.lang) })}
            {Trend && trend && <Trend aria-label={names.enumLabel("trend", trend)} className="size-3.5" strokeWidth={1.75} />}
          </span>
        )}
        {fits && <span>{fits}</span>}
      </p>
    )}
  </>;
}

/** The sentences of this card come from answerText(). */
interface CardProps extends CardText {
  o: Opportunity;
  meta: Meta;
  t: Translate;
  names: Names;
  active: boolean;
  pinned: boolean;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}

/** Uniform Opportunity Card: who, why this one, what to check. One line each, from cardText.ts. No rank or score. */
export function OpportunityRow({ o, meta, t, names, active, pinned, fits, met, why, check, onHover, onOpen }: CardProps) {
  return (
    <ResultRow
      active={active}
      pinned={pinned}
      label={t("ask.aboutAnchor", { name: opportunityName(o, names) })}
      onHover={(over) => onHover(over ? o.id : null)}
      onOpen={() => onOpen(o.id)}
    >
      <Who o={o} fits={fits} meta={meta} t={t} names={names} />
      {met.map((line) => <p key={line} className="mt-1 text-xs text-pretty text-text first-of-type:mt-2">{line}</p>)}
      {why && <p className="mt-2 text-xs text-pretty text-text-muted">{why}</p>}
      {check && (
        <p className="mt-1 flex items-start gap-2 text-xs text-text-subtle">
          <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <span className="min-w-0">{check}</span>
        </p>
      )}
    </ResultRow>
  );
}
