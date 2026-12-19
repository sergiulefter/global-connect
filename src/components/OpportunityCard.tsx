"use client";

import { Minus, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { ResultRow } from "./ResultRow";
import type { Meta } from "@/shared/api";
import { PositionEvidence } from "./Positions";
import type { Condition, GroupCondition } from "@/shared/condition";
import { GroupEvidence } from "./GroupEvidence";
import type { Opportunity } from "@/shared/opportunity";
import type { Translate } from "@/app/providers";
import { formatReach } from "@/i18n/format";
import { cardReasons, riskSentence, type Names } from "@/i18n/sentences";
import { Badge } from "./Badge";
import { differingFits, fitGroups } from "./compare";
import { divisionVar } from "./division";

export function memberNames(o: Opportunity): string {
  return o.project?.title ?? o.members.map((m) => m.name).join(" · ");
}

/**
 * Who: one unit per member (Division dot, name, Talent type, External badge).
 * A unit never breaks; units wrap whole, with no separator between them.
 */
function MemberUnits({ o, meta, t, names, nameClass }: { o: Opportunity; meta: Meta; t: Translate; names: Names; nameClass: string }) {
  if (o.project) return <span className={nameClass}>{o.project.title}</span>;
  return (
    <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      {o.ideaType && <span className="w-full text-xs text-text-muted">{t("card.idea", { type: names.enumLabel("projectType", o.ideaType) })}</span>}
      {o.members.map((m) => (
        <TalentUnit key={m.id} talent={m} meta={meta} t={t} names={names} nameClass={nameClass} />
      ))}
    </span>
  );
}

export function TalentUnit({ talent, meta, names, t, nameClass = "text-base font-semibold" }: {
  talent: Meta["talents"][number]; meta: Meta; names: Names; t: Translate; nameClass?: string;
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
      <span className={`max-w-full shrink-0 truncate ${nameClass}`}>{talent.name}</span>
      <span className="min-w-0 truncate text-xs font-normal text-text-muted">{names.enumLabel("talentType", talent.type)}</span>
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

const TREND_ICON = { rising: TrendingUp, stable: Minus, falling: TrendingDown };

export function ProjectLine({ o, t, names }: { o: Opportunity; t: Translate; names: Names }) {
  const p = o.project;
  if (!p) return null;
  return (
    <div className="mt-1 grid gap-1 text-xs text-text-muted">
      <span>{names.enumLabel("projectType", p.type)} · {names.enumLabel("projectStatus", p.status)}</span>
      {o.assignments?.map(({ talentId, role }) => (
        <span key={talentId}>{names.talent(talentId)} · {names.enumLabel("role", role)}</span>
      ))}
      {!o.assignments && <span>{o.fitsRoles.length ? t("card.fits", { roles: names.list(o.fitsRoles.map((role) => names.enumLabel("role", role))) }) : t("capacity.unknown")}</span>}
    </div>
  );
}

/** The line under the member units: total Reach (Trend for one member) and Fits. No Fee on cards. */
function ReachFeeLine({ o, t, names }: { o: Opportunity; t: Translate; names: Names }) {
  if (o.project) return <ProjectLine o={o} t={t} names={names} />;
  const reachKnown = o.members.filter((m) => m.reach != null);
  const reach = reachKnown.reduce((s, m) => s + (m.reach ?? 0), 0);
  const single = o.members.length === 1 ? o.members[0] : null;
  const Trend = single?.reachTrend ? TREND_ICON[single.reachTrend] : null;
  const roleWords = (roles: readonly string[]) => names.list(roles.map((r) => names.enumLabel("role", r).toLowerCase()));
  const nameOf = (id: string) => o.members.find((m) => m.id === id)?.name ?? names.talent(id);
  // One "Fits as" for the card, unless the members of a group for a Project do not fit the same Roles.
  const perMember = differingFits(o);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-subtle">
      {reachKnown.length > 0 && (
        <span className="tabular inline-flex items-center gap-1">
          {t("card.reach", { reach: formatReach(reach, names.lang) })}
          {Trend && single?.reachTrend && (
            <Trend aria-label={names.enumLabel("trend", single.reachTrend)} className="size-3.5" strokeWidth={1.75} />
          )}
        </span>
      )}
      {o.assignments?.map(({ talentId, role }) => (
        <span key={talentId}>{nameOf(talentId)} · {names.enumLabel("role", role)}</span>
      ))}
      {o.capacityWarning && <span className="font-medium text-text">{t(`capacity.short.${o.capacityWarning}`)}</span>}
      {!o.assignments && o.capacityWarning !== "unmatched" && (perMember
        ? fitGroups(perMember).map((group) => (
            <span key={group.roles.join()}>
              {t("card.fitsWho", { roles: roleWords(group.roles), names: names.list(group.talentIds.map(nameOf)) })}
            </span>
          ))
        : o.fitsRoles.length > 0 && <span>{t("card.fits", { roles: roleWords(o.fitsRoles) })}</span>)}
    </div>
  );
}

/** What to check: the first Risk (excluding reach_gap), "+n" for the others. No Unknown count. */
function CheckLine({ o, t, names }: { o: Opportunity; t: Translate; names: Names }) {
  const risks = o.risks.filter((r) => r.code !== "reach_gap");
  if (risks.length === 0) return null;
  const first = risks[0];
  const more = risks.length - 1;
  const text = riskSentence(first, names);
  return (
    <div className="mt-1 flex min-w-0 items-center gap-3 text-xs text-text-muted">
      <span title={text} className="flex min-w-0 items-start gap-2">
        <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{text}</span>
      </span>
      {more > 0 && <span className="tabular shrink-0 text-text-subtle">{t("card.moreRisks", { n: more })}</span>}
    </div>
  );
}

interface CardProps {
  positions: Condition[];
  rules: GroupCondition[];
  o: Opportunity;
  meta: Meta;
  t: Translate;
  names: Names;
  active: boolean;
  pinned: boolean;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}

/** Uniform Opportunity Card: who, why this one (Project-grounded sentences), what to check. No rank or score. */
export function OpportunityRow({ o, positions, rules, meta, t, names, active, pinned, onHover, onOpen }: CardProps) {
  const reasons = cardReasons(o, names);
  return (
    <ResultRow
      active={active}
      pinned={pinned}
      label={t("ask.aboutAnchor", { name: memberNames(o) })}
      onHover={(over) => onHover(over ? o.id : null)}
      onOpen={() => onOpen(o.id)}
    >
      <MemberUnits o={o} meta={meta} t={t} names={names} nameClass="text-base font-semibold" />
      <ReachFeeLine o={o} t={t} names={names} />
      <PositionEvidence positions={positions} ids={o.positionTalentIds} labels={{ meta, names, t }} />
      <GroupEvidence rules={rules} evidence={o.groupEvidence} labels={{ meta, names, t }} />
      <div className="mt-2 flex flex-col gap-0.5 text-xs text-text-muted">
        {reasons.map((line, i) => (
          <p key={i} className="text-pretty">{line}</p>
        ))}
      </div>
      <CheckLine o={o} t={t} names={names} />
    </ResultRow>
  );
}
