import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { memo } from "react";
import snapshot from "@/app/landing-snapshot.json";
import type { Translate } from "@/app/providers";
import { reasonSentence, type Names } from "@/i18n/sentences";
import { formatReach } from "@/i18n/format";
import type { Opportunity } from "@/shared/opportunity";
import { Badge } from "./Badge";
import { RouteView } from "./CardDetail";
import { edgeOf } from "./compare";
import { divisionIndexOf } from "./OpportunityCard";
import { ScoreMark } from "./ScoreMark";
import { divisionVar } from "./division";
import { afterApproval, answer, EASE, focus, meta, span } from "./landing-story";

/** One line of the ranking, without the controls of the app. */
function LandingRow({ o, list, rank, t, names, marked }: { o: Opportunity; list: Opportunity[]; rank: number; t: Translate; names: Names; marked?: boolean }) {
  const member = o.members[0];
  const edge = edgeOf(o, list);
  return (
    <div className={`grid grid-cols-[1.5rem_1fr_auto] items-center gap-3 rounded-panel px-3 py-2.5 transition-colors duration-300 ${marked ? "bg-mark" : ""}`}>
      <span className="tabular text-xs text-text-subtle">{String(rank).padStart(2, "0")}</span>
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="size-2 shrink-0 self-center rounded-full" style={{ background: divisionVar(divisionIndexOf(meta, member.divisionId)) }} />
          <span className="truncate text-base font-semibold">{member.name}</span>
          <span className="shrink-0 text-xs text-text-muted">{names.enumLabel("talentType", member.type)}</span>
          {member.isExternal && <Badge>{t("card.external")}</Badge>}
        </div>
        {edge && <p className="mt-0.5 truncate text-xs text-text-muted">{reasonSentence(edge.reason, o, names)}</p>}
      </div>
      <ScoreMark score={o.score} />
    </div>
  );
}

export const ResultRows = memo(function ResultRows({ list, count, t, names, note, markedId }: { list: Opportunity[]; count: number; t: Translate; names: Names; note?: string; markedId?: string }) {
  return (
    <div inert className="glass mt-6 min-h-0 shrink-0 overflow-hidden rounded-panel p-1 lg:mt-8">
      {note && <p className="px-3 pt-2 pb-1 text-xs text-text-muted">{note}</p>}
      <AnimatePresence initial={false}>
        {list.slice(0, count).map((o, i) => (
          <motion.div key={o.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.36, ease: EASE }} className={`${i > 0 ? "border-t border-line" : ""} ${i >= 3 ? "max-lg:hidden" : ""}`}>
            <LandingRow o={o} list={list} rank={i + 1} t={t} names={names} marked={o.members.some((m) => m.id === markedId)} />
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
        <h3 className="mb-3 text-xs font-medium text-text-subtle">{t("landing.why.reasons")}</h3>
        <ul className="flex flex-col gap-2.5">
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
  const typed = sentence.slice(0, Math.round(span(local, 0.02, 0.26) * sentence.length));
  const proposal = local >= 0.3;
  const pressing = local >= 0.5 && !approved;
  const hidden = t("results.hiddenOne", { reasons: t("results.hiddenReason.unavailable") });
  return (
    <div inert className="mt-6 flex min-h-0 flex-col gap-3 lg:mt-8">
      <div className="rounded-panel border border-line bg-raised px-4 py-3 text-base">
        {typed}
        {typed.length < sentence.length && <span aria-hidden className="ml-0.5 inline-block h-5 w-px translate-y-1 animate-pulse bg-text" />}
      </div>
      <AnimatePresence>
        {proposal && (
          <motion.div initial={reduce ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}
            className="glass-strong flex items-center gap-4 rounded-panel px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-text-subtle">{name} · {t("landing.approve.field")}</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-base">
                <span className="text-text-muted line-through decoration-text-subtle">{t("landing.approve.available")}</span>
                <ArrowRight aria-hidden className="size-3.5 self-center text-text-subtle" />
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
        )}
      </AnimatePresence>
      <ResultRows list={(approved ? afterApproval : answer).opportunities} count={3} t={t} names={names}
        note={approved ? hidden : undefined} markedId={proposal && !approved ? snapshot.unavailableId : undefined} />
    </div>
  );
}
