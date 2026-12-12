import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { memo } from "react";
import snapshot from "@/app/landing-snapshot.json";
import type { Translate } from "@/app/providers";
import { reasonSentence, type Names } from "@/i18n/sentences";
import { formatReach } from "@/i18n/format";
import type { Opportunity } from "@/shared/opportunity";
import { Badge } from "./Badge";
import { RouteView } from "./CardDetail";
import { divisionIndexOf, OpportunityRow } from "./OpportunityCard";
import { ScoreMark } from "./ScoreMark";
import { divisionVar } from "./division";
import { afterApproval, answer, EASE, focus, meta, span } from "./landing-story";

export const ResultRows = memo(function ResultRows({ list, count, t, names, note }: { list: Opportunity[]; count: number; t: Translate; names: Names; note?: string }) {
  return (
    <div inert className="glass mt-6 min-h-0 overflow-hidden rounded-panel px-1 pb-1 lg:mt-8">
      {note && <p className="px-3 pt-3 pb-2 text-xs text-text-muted">{note}</p>}
      <AnimatePresence initial={false}>
        {list.slice(0, count).map((o, i) => (
          <motion.div key={o.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: EASE }} className={i >= 3 ? "max-lg:hidden" : undefined}>
            <OpportunityRow o={o} list={list} meta={meta} t={t} names={names} rank={i + 1}
              active={i === 0} pinned={false} onHover={() => {}} onPin={() => {}} onOpen={() => {}} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
});

export function WhyPanel({ local, t, names }: { local: number; t: Translate; names: Names }) {
  const reduce = useReducedMotion() ?? false;
  const member = focus.members[0];
  const rank = answer.opportunities.indexOf(focus) + 1;
  return (
    <div inert className="glass-strong glow-corner mt-6 min-h-0 overflow-hidden rounded-panel p-4 lg:mt-8"
      style={{ ["--active-division" as string]: divisionVar(divisionIndexOf(meta, member.divisionId)) }}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="tabular text-xs text-text-subtle">{t("card.rank", { n: rank })}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="size-2 self-center rounded-full" style={{ background: divisionVar(divisionIndexOf(meta, member.divisionId)) }} />
            <span className="text-md font-semibold">{member.name}</span>
            <span className="text-xs text-text-muted">{names.enumLabel("talentType", member.type)}</span>
            {member.isExternal && <Badge>{t("card.external")}</Badge>}
          </div>
          {member.reach != null && <div className="tabular mt-1 text-xs text-text-subtle">{t("card.reach", { reach: formatReach(member.reach, names.lang) })}</div>}
        </div>
        <ScoreMark score={focus.score} size="2xl" count />
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-3 text-xs font-medium text-text-subtle">{t("card.connected")}</h3>
        <RouteView path={focus.connectionPaths[0]} delay={0.2} o={focus} meta={meta} t={t} names={names} reduce={reduce} />
      </div>
      <div className="mt-4 border-t border-line pt-4 max-lg:hidden">
        <h3 className="mb-3 text-xs font-medium text-text-subtle">{t("card.whyScore")}</h3>
        <ul className="flex flex-col gap-2.5">
          {focus.reasons.map((r, i) => {
            const fill = span(local, 0.15 + i * 0.05, 0.4 + i * 0.05);
            return (
              <li key={r.component} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 text-xs" title={reasonSentence(r, focus, names)}>
                <span className="truncate text-text-muted">{t(`reason.${r.component}.label`)}</span>
                <span className="h-0.5 overflow-hidden rounded-full bg-meter-track">
                  <span className="block h-full origin-left bg-meter-fill" style={{ width: `${(r.points / r.maxPoints) * 100}%`, transform: `scaleX(${fill})` }} />
                </span>
                <span className="tabular text-right text-text-muted">{t("card.points", { points: r.points, maxPoints: r.maxPoints })}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function PitchCard({ local, t, names }: { local: number; t: Translate; names: Names }) {
  const pitch = snapshot.pitch[names.lang];
  const sentences = pitch.text.match(/[^.!?]+[.!?]+["”]?\s*/g) ?? [pitch.text];
  const out = span(local, 0.4, 0.55);
  return (
    <div className="glass-strong mt-6 min-h-0 overflow-hidden rounded-panel p-5 lg:mt-8">
      <div className="flex items-center justify-between gap-3">
        <Badge>{t("card.aiLabel")}</Badge>
        <span className="truncate text-xs text-text-subtle">{focus.members[0].name} · {answer.anchor!.name}</span>
      </div>
      <h3 className="mt-4 text-lg font-semibold transition-opacity duration-300" style={{ opacity: out }}>{pitch.title}</h3>
      <p className="mt-3 text-base text-text-muted max-lg:line-clamp-4">
        {sentences.map((s, i) => (
          <span key={i} className="transition-opacity duration-300" style={{ opacity: span(local, 0.5 + i * 0.1, 0.6 + i * 0.1) }}>{s}</span>
        ))}
      </p>
    </div>
  );
}

export function ApprovePanel({ local, t, names, approved }: { local: number; t: Translate; names: Names; approved: boolean }) {
  const reduce = useReducedMotion();
  const name = names.talent(snapshot.unavailableId);
  const sentence = t("landing.approve.typed", { name });
  const typed = sentence.slice(0, Math.round(span(local, 0.02, 0.28) * sentence.length));
  const proposal = local >= 0.32;
  const pressing = local >= 0.52 && !approved;
  const hidden = t("results.hiddenOne", { reasons: t("results.hiddenReason.unavailable") });
  return (
    <div inert className="mt-6 flex min-h-0 flex-col gap-3 lg:mt-8">
      <div className="rounded-panel border border-line bg-raised px-4 py-3 text-md">
        {typed}
        {typed.length < sentence.length && <span aria-hidden className="ml-0.5 inline-block h-5 w-px translate-y-1 animate-pulse bg-text" />}
      </div>
      <AnimatePresence>
        {proposal && (
          <motion.div initial={reduce ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}
            className="glass-strong rounded-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-base font-semibold">{name}</span>
              <Badge>{approved ? <span className="inline-flex items-center gap-1"><Check className="size-3" aria-hidden />{t("landing.approve.approved")}</span> : t("landing.approve.pending")}</Badge>
            </div>
            <div className="mt-3 text-xs text-text-subtle">{t("landing.approve.field")}</div>
            <div className="mt-1 grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-text-subtle">{t("landing.approve.before")}</div><div className="mt-0.5 text-base">{t("landing.approve.available")}</div></div>
              <div className="rounded-control bg-mark px-2 py-1"><div className="text-text-subtle">{t("landing.approve.after")}</div><div className="mt-0.5 text-base">{t("landing.approve.unavailable")}</div></div>
            </div>
            {!approved && (
              <div className="mt-4 flex">
                <span className={`inline-flex h-9 items-center rounded-control bg-text px-4 text-xs font-medium text-text-on-light transition-transform duration-150 ${pressing ? "scale-95" : ""}`}>
                  {t("landing.approve.button")}
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {approved && <ResultRows list={afterApproval.opportunities} count={3} t={t} names={names} note={hidden} />}
    </div>
  );
}
