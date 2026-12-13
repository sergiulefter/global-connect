"use client";

import { ArrowDown, ArrowUp, CircleHelp, Minus, PanelRightOpen, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import type { Meta } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Translate } from "@/app/providers";
import { formatMoney, formatReach } from "@/i18n/format";
import { reasonSentence, riskSentence, type Names } from "@/i18n/sentences";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { differingFits, edgeOf, fitGroups, whyFirst } from "./compare";
import { divisionVar } from "./division";
import { FirstCardSurface } from "./FirstCardSurface";
import { ScoreMark } from "./ScoreMark";

const SPRING = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 } as const;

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
        <span key={m.id} className="inline-flex max-w-full min-w-0 items-baseline gap-1.5 overflow-hidden whitespace-nowrap">
          <span
            aria-label={m.divisionName}
            title={m.divisionName}
            className="size-2 shrink-0 self-center rounded-full"
            style={{ background: divisionVar(divisionIndexOf(meta, m.divisionId)) }}
          />
          <span className={`max-w-full shrink-0 truncate ${nameClass}`}>{m.name}</span>
          <span className="min-w-0 truncate text-xs font-normal text-text-muted">{names.enumLabel("talentType", m.type)}</span>
          {m.isExternal && (
            <span className="self-center">
              <Badge>{t("card.external")}</Badge>
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

export function divisionIndexOf(meta: Meta, divisionId: string): number {
  return meta.divisions.findIndex((d) => d.id === divisionId);
}

function feeLine(o: Opportunity, t: Translate, names: Names): string {
  const known = o.members.filter((m) => m.fee != null);
  if (known.length === 0) return t("card.feeUnknown");
  const sum = formatMoney(
    known.reduce((s, m) => s + (m.fee ?? 0), 0),
    names.lang,
  );
  return known.length === o.members.length ? t("card.feeAbout", { sum }) : t("card.feeAtLeast", { sum });
}

const TREND_ICON = { rising: TrendingUp, stable: Minus, falling: TrendingDown };

export function ProjectLine({ o, t, names }: { o: Opportunity; t: Translate; names: Names }) {
  const p = o.project;
  if (!p) return null;
  return (
    <div className="mt-1 grid gap-1 text-xs text-text-muted">
      <span>{names.enumLabel("projectType", p.type)} · {names.enumLabel("projectStatus", p.status)}</span>
      <span>{o.fitsRoles.length ? t("card.fits", { roles: names.list(o.fitsRoles.map((role) => names.enumLabel("role", role))) }) : t("card.noListedRole")}</span>
      <span className="text-text-subtle">{t("history.resolved", { name: t(`history.${p.profile}`) })}</span>
    </div>
  );
}

/** The line under the member units: total Reach (Trend for one member), Fee, Fits. */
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
      <span className="tabular">{feeLine(o, t, names)}</span>
      {o.assignments?.map(({ talentId, role }) => (
        <span key={talentId}>{nameOf(talentId)} · {names.enumLabel("role", role)}</span>
      ))}
      {perMember
        ? fitGroups(perMember).map((group) => (
            <span key={group.roles.join()}>
              {t("card.fitsWho", { roles: roleWords(group.roles), names: names.list(group.talentIds.map(nameOf)) })}
            </span>
          ))
        : o.fitsRoles.length > 0 && <span>{t("card.fits", { roles: roleWords(o.fitsRoles) })}</span>}
    </div>
  );
}

/** What to check: the first Risk, "+n" for the others, the number of Unknowns. */
function CheckLine({ o, t, names, lines }: { o: Opportunity; t: Translate; names: Names; lines: 1 | 2 }) {
  if (o.risks.length === 0 && o.unknowns.length === 0) return null;
  const shown = lines === 2 ? o.risks.slice(0, 2) : o.risks.slice(0, 1);
  const more = o.risks.length - shown.length;
  return (
    <div className={`flex min-w-0 gap-3 text-xs text-text-muted ${lines === 2 ? "flex-col" : "items-center"}`}>
      {shown.map((r, i) => {
        const text = riskSentence(r, names);
        return (
          <span key={i} title={text} className="flex min-w-0 items-start gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span className={lines === 2 ? "line-clamp-2" : "truncate"}>{text}</span>
          </span>
        );
      })}
      {(more > 0 || o.unknowns.length > 0) && (
        <span className="flex shrink-0 items-center gap-3 text-text-subtle">
          {more > 0 && <span className="tabular">{t("card.moreRisks", { n: more })}</span>}
          {o.unknowns.length > 0 && (
            <span className="tabular inline-flex items-center gap-1" title={t("card.unknownCount", { n: o.unknowns.length })}>
              <CircleHelp aria-hidden className="size-3.5" strokeWidth={1.75} />
              {o.unknowns.length}
            </span>
          )}
        </span>
      )}
    </div>
  );
}

interface CardProps {
  showScore: boolean;
  o: Opportunity;
  list: Opportunity[];
  meta: Meta;
  t: Translate;
  names: Names;
  active: boolean;
  pinned: boolean;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}

/** The first card: larger, glass-strong, glow in the active Division colour, "Why first". */
export function FirstCard({ o, list, meta, t, names, pinned, onHover, onOpen, countKey, showScore }: CardProps & { countKey: string }) {
  const second = list[1];
  const w = showScore && second ? whyFirst(o, second) : null;
  const secondName = second ? (second.members.length === 1 ? memberNames(second) : t("card.numberTwo")) : "";
  return (
    <FirstCardSurface pinned={pinned} onHover={(over) => onHover(over ? o.id : null)}>
      <div className="pointer-events-none relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="tabular text-xs text-text-subtle">{t("card.rank", { n: 1 })}</div>
          <h3 className="mt-1">
            <MemberUnits o={o} meta={meta} t={t} names={names} nameClass="text-md font-semibold" />
          </h3>
          <ReachFeeLine o={o} t={t} names={names} />
        </div>
        {showScore && <ScoreMark key={countKey} score={o.score} size="2xl" count />}
      </div>

      {w && (
        <div className="pointer-events-none relative mt-4 border-t border-line pt-3">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-text">{t("card.whyFirst")}</span>
            {!w.equal && <span className="truncate text-text-subtle">{t("card.whyFirstVs", { name: secondName })}</span>}
          </div>
          {w.equal ? (
            <p className="mt-2 text-xs text-text-muted">{t("card.equal", { name: secondName })}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {w.ahead.map((r) => (
                <li key={r.component} className="grid grid-cols-[auto_1fr] items-start gap-x-2 text-xs">
                  <ArrowUp aria-label={t("card.ahead")} className="mt-0.5 size-3.5 text-text-muted" strokeWidth={2} />
                  <span>
                    <span className="text-text-subtle">{t(`reason.${r.component}.label`)} · </span>
                    <span className="text-text">{reasonSentence(r, o, names)}</span>
                  </span>
                </li>
              ))}
              {w.behind && (
                <li className="grid grid-cols-[auto_1fr] items-start gap-x-2 text-xs">
                  <ArrowDown aria-label={t("card.behindLabel")} className="mt-0.5 size-3.5 text-text-subtle" strokeWidth={2} />
                  <span>
                    <span className="text-text-subtle">{t(`reason.${w.behind.component}.label`)} · </span>
                    <span className="text-text-muted">{t("card.behind", { name: secondName })}</span>
                  </span>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {(o.risks.length > 0 || o.unknowns.length > 0) && (
        <div className="pointer-events-none relative mt-3 border-t border-line pt-3">
          <CheckLine o={o} t={t} names={names} lines={2} />
        </div>
      )}

      {/* The button stays in flow and its hit area covers the entire card. */}
      <Button
        className="mt-4 after:absolute after:inset-0 after:rounded-panel"
        size="sm"
        variant="ghost"
        onFocus={() => onHover(o.id)}
        onBlur={() => onHover(null)}
        onClick={() => onOpen(o.id)}
        aria-label={t("card.openDetailFor", { rank: 1, names: memberNames(o) })}
      >
        <PanelRightOpen aria-hidden className="size-3.5" />
        {t("card.openDetail")}
      </Button>
    </FirstCardSurface>
  );
}

/** Rows 2 to 10: who, the Edge, what to check. One line each, cut with "…". */
export function OpportunityRow({ o, list, meta, t, names, rank, active, pinned, onHover, onOpen, showScore }: CardProps & { rank: number }) {
  const edge = showScore ? edgeOf(o, list) : null;
  const edgeText = edge ? reasonSentence(edge.reason, o, names) : "";
  return (
    <div onPointerEnter={() => onHover(o.id)} onPointerLeave={() => onHover(null)} className="group relative border-t border-line">
      {active && (
        <motion.span
          layoutId="row-highlight"
          transition={SPRING}
          className={`absolute inset-0 rounded-panel bg-mark ${pinned ? "ring-1 ring-line-strong ring-inset" : ""}`}
        />
      )}
      <div className="pointer-events-none relative grid grid-cols-[1.5rem_1fr_auto] gap-3 px-3 py-3">
        <span className="tabular pt-0.5 text-xs text-text-subtle">{String(rank).padStart(2, "0")}</span>
        <div className="min-w-0">
          <MemberUnits o={o} meta={meta} t={t} names={names} nameClass="text-base font-semibold" />
          <ReachFeeLine o={o} t={t} names={names} />
          {edge && (
            <p className="mt-2 truncate text-xs" title={edgeText}>
              <span className="text-text-subtle">{t(edge.kind === "edge" ? "card.edge" : "card.strength")} · </span>
              <span className="text-text">{edgeText}</span>
            </p>
          )}
          <div className="mt-1">
            <CheckLine o={o} t={t} names={names} lines={1} />
          </div>
        </div>
        <div className="flex flex-col items-end justify-between gap-2">
          {showScore && <ScoreMark score={o.score} />}
        </div>
      </div>
      <button
        type="button"
        onFocus={() => onHover(o.id)}
        onBlur={() => onHover(null)}
        onClick={() => onOpen(o.id)}
        aria-label={t("card.openDetailFor", { rank, names: memberNames(o) })}
        className="absolute inset-0 rounded-panel text-text-subtle hover:text-text focus-visible:text-text"
      >
        <span className={`absolute right-2 bottom-2 grid size-11 place-items-center lg:size-9 ${
          active || pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }`}>
          <PanelRightOpen aria-hidden className="size-4" />
        </span>
      </button>
    </div>
  );
}
