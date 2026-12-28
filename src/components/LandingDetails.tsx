import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { memo } from "react";
import snapshot from "@/app/landing-snapshot.json";
import type { Translate } from "@/app/providers";
import { reasonSentence, type Names } from "@/i18n/sentences";
import type { Opportunity } from "@/shared/opportunity";
import { Badge } from "./Badge";
import { RouteView } from "./CardDetail";
import { edgeOf } from "./compare";
import { divisionIndexOf } from "./OpportunityCard";
import { PitchDraft, PitchLoading } from "./PitchContent";
import { ScoreMark } from "./ScoreMark";
import { divisionVar } from "./division";
import { afterApproval, answer, EASE, focus, meta, span } from "./landing-story";

/** One line of the ranking, without the controls of the app. */
function LandingRow({ o, list, rank, t, names, marked, compact }: { compact?: boolean; o: Opportunity; list: Opportunity[]; rank: number; t: Translate; names: Names; marked?: boolean }) {
  const member = o.members[0];
  const edge = compact ? null : edgeOf(o, list);
  return (
    <div className={`grid grid-cols-[1.5rem_1fr_auto] items-center gap-3 rounded-panel px-3 ${compact ? "py-0.5 lg:py-1" : "py-2.5"} transition-colors duration-300 ${marked ? "bg-mark" : ""}`}>
      <span className="tabular text-xs text-text-subtle">{String(rank).padStart(2, "0")}</span>
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="size-2 shrink-0 self-center rounded-full" style={{ background: divisionVar(divisionIndexOf(meta, member.divisionId)) }} />
          <span className="text-base font-semibold">{member.name.split(" (")[0]}</span>
          <span className={`shrink-0 text-xs text-text-muted ${compact ? "max-lg:hidden" : ""}`}>{names.enumLabel("talentType", member.type)}</span>
          {member.isExternal && <Badge>{t("card.external")}</Badge>}
        </div>
        {edge && <p className="mt-0.5 text-xs text-pretty text-text-muted">{reasonSentence(edge.reason, o, names)}</p>}
      </div>
      <ScoreMark score={o.score} />
    </div>
  );
}

export const ResultRows = memo(function ResultRows({ list, count, t, names, compact, markedId }: { list: Opportunity[]; count: number; t: Translate; names: Names; compact?: boolean; markedId?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`glass min-h-0 shrink-0 overflow-hidden rounded-panel p-1 ${compact ? "" : "mt-3 lg:mt-8"}`}>
      {/* Keep the Globe and heading still as the five ranked rows appear. */}
      <AnimatePresence initial={false}>
        {list.slice(0, compact ? count : list.length).map((o, i) => (
          <motion.div key={o.id} layout={compact && !reduce} aria-hidden={i >= count} initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={i < count ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: reduce ? 0 : 0.36, ease: EASE }} className={`${i > 0 ? "border-t border-line" : ""} ${i >= 3 ? "max-lg:hidden" : ""}`}>
            <LandingRow compact={compact} o={o} list={list} rank={i + 1} t={t} names={names} marked={o.members.some((m) => m.id === markedId)} />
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
  const strongest = focus.reasons.filter((r) => r.applicable).sort((a, b) => b.points - a.points).slice(0, 3);
  return (
    <div className="glass-strong glow-corner mt-3 min-h-0 rounded-panel p-3 lg:p-4 lg:[@media(min-height:820px)]:mt-8"
      style={{ ["--active-division" as string]: divisionVar(divisionIndexOf(meta, member.divisionId)) }}>
      <div className="hidden items-start justify-between gap-4 lg:flex">
        <div className="min-w-0">
          <div className="tabular text-xs text-text-subtle">{t("card.rank", { n: rank })}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="size-2 self-center rounded-full" style={{ background: divisionVar(divisionIndexOf(meta, member.divisionId)) }} />
            <span className="text-md font-semibold">{member.name}</span>
            <span className="text-xs text-text-muted">{names.enumLabel("talentType", member.type)}</span>
            {member.isExternal && <Badge>{t("card.external")}</Badge>}
          </div>
        </div>
        <ScoreMark score={focus.score} size="2xl" count />
      </div>
      <div className="lg:mt-2 lg:border-t lg:border-line lg:pt-2">
        <h3 className="mb-2 text-xs font-medium text-text-subtle [@media(max-height:800px)]:hidden">{t("card.connected")}</h3>
        <RouteView path={focus.connectionPaths[0]} delay={0.2} o={focus} meta={meta} t={t} names={names} reduce={reduce} />
      </div>
      <div className="mt-2 border-t border-line pt-2 max-lg:hidden">
        <h3 className="mb-2 text-xs font-medium text-text-subtle">{t("landing.why.reasons")}</h3>
        <ul className="flex flex-col gap-1">
          {strongest.map((r, i) => (
            <li key={r.component} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 text-base transition-opacity duration-300"
              style={{ opacity: span(local, 0.2 + i * 0.12, 0.35 + i * 0.12) }}>
              <span>{reasonSentence(r, focus, names)}</span>
              <span className="tabular text-xs text-text-subtle">{t("card.points", { points: r.points, maxPoints: r.maxPoints })}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function PitchCard({ local, t }: { local: number; t: Translate }) {
  const ready = local === 1;
  const pitch = { title: t("landing.pitch.name"), text: t("landing.pitch.text") };
  return (
    <section className="landing-draft glass-strong mt-3 shrink-0 rounded-panel p-3 lg:mt-8 lg:p-5 [&_input]:text-ellipsis">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-xs font-medium text-text-muted">
          {t("card.pitch")} · {focus.members[0].name} · {answer.anchor!.name}
        </h3>
        <Badge>{t("card.aiLabel")}</Badge>
      </div>
      {/* Keep the finished draft in layout while the skeleton is visible. */}
      <div className="relative">
        {!ready && <div className="absolute inset-0 flex flex-col justify-center"><PitchLoading t={t} /></div>}
        <div className={`transition-opacity duration-(--duration-base) ${ready ? "opacity-100" : "invisible opacity-0"}`}>
          <PitchDraft t={t} pitch={pitch} newIdea={!!focus.ideaType} />
        </div>
      </div>
    </section>
  );
}

export function ApprovePanel({ local, t, names, approved }: { local: number; t: Translate; names: Names; approved: boolean }) {
  const reduce = useReducedMotion();
  const name = names.talent(snapshot.unavailableId);
  const sentence = t("landing.approve.typed", { name });
  const typed = sentence.slice(0, Math.round(span(local, 0.02, 0.26) * sentence.length));
  const proposal = local >= 0.3;
  const pressing = local >= 0.5 && !approved;
  return (
    <div className="mt-3 flex min-h-0 flex-col gap-2 lg:mt-8 lg:gap-4">
      <div className="grid rounded-panel border border-line bg-raised px-3 py-2 text-base lg:p-4">
        <span aria-hidden className="invisible col-start-1 row-start-1">{sentence}</span>
        <span className="col-start-1 row-start-1">
          {typed}
          {typed.length < sentence.length && <span aria-hidden className="ml-0.5 inline-block h-5 w-px translate-y-1 animate-pulse bg-text" />}
        </span>
      </div>
      <motion.div initial={false} aria-hidden={!proposal} animate={{ opacity: proposal ? 1 : 0, y: proposal ? 0 : -12 }}
        transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}
        className="glass-strong flex min-h-16 items-center gap-3 rounded-panel px-3 py-2 lg:p-4">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-text-subtle">{name} · {t("landing.approve.field")}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs lg:text-base">
            <span className="hidden text-text-muted line-through decoration-text-subtle lg:inline">{t("landing.approve.available")}</span>
            <ArrowRight aria-hidden className="hidden size-3.5 self-center text-text-subtle lg:block" />
            <span className="font-medium">{t("landing.approve.unavailable")}</span>
          </div>
        </div>
        {approved
          ? <Badge><span className="inline-flex items-center gap-1"><Check className="size-3" aria-hidden />{t("landing.approve.approved")}</span></Badge>
          : (
            <span className={`inline-flex h-9 shrink-0 items-center rounded-control bg-text px-4 text-xs font-medium text-text-on-light transition-transform duration-150 ${pressing ? "scale-95" : ""}`}>
              {t("landing.approve.button")}
            </span>
          )}
      </motion.div>
      <ResultRows list={(approved ? afterApproval : answer).opportunities} count={3} t={t} names={names}
        compact markedId={proposal && !approved ? snapshot.unavailableId : undefined} />
    </div>
  );
}
