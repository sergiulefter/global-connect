"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowRight, ArrowUp, Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp, type Translate } from "@/app/providers";
import { makeNames, reasonSentence, type Names } from "@/i18n/sentences";
import { formatReach } from "@/i18n/format";
import { answerSchema, metaSchema, type Answer, type Meta } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import { Backdrop } from "@/components/Backdrop";
import { Badge } from "@/components/Badge";
import { RouteView } from "@/components/CardDetail";
import { FilterChip } from "@/components/FilterChip";
import { LandingGlobe } from "@/components/LandingGlobe";
import { NeuralNet } from "@/components/NeuralNet";
import { divisionIndexOf, OpportunityRow } from "@/components/OpportunityCard";
import { ScoreMark } from "@/components/ScoreMark";
import { SegmentedControl } from "@/components/SegmentedControl";
import { chipsFor } from "@/components/query-chips";
import { divisionVar } from "@/components/division";
import snapshot from "./landing-snapshot.json";

/*
  The landing page: one real search from the app, told by the scroll.
  The data is a snapshot of the API (meta, the answer to the demo question
  and its Pitch), so the page needs no database and no model.
*/
const meta: Meta = metaSchema.parse(snapshot.meta);
const answer: Answer = answerSchema.parse(snapshot.answer);
const focus = answer.opportunities.find((o) => o.id === snapshot.focusId)!;
const afterApproval: Answer = {
  ...answer,
  opportunities: answer.opportunities.filter((o) => !o.members.some((m) => m.id === snapshot.unavailableId)),
};

const STEPS = ["ask", "interpret", "engine", "why", "pitch", "approve"] as const;
const STAGES = ["hero", ...STEPS, "close"] as const;
type Stage = (typeof STAGES)[number];
const EASE = [0.22, 1, 0.36, 1] as const;

/** How long each stage plays once it is reached, in seconds. */
const DURATION: Record<Stage, number> = { hero: 1, ask: 2.2, interpret: 3.2, engine: 2.4, why: 3, pitch: 4.6, approve: 4, close: 1 };

const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
/** Part of a stage's timeline, from `a` to `b`, as 0 to 1. */
const span = (local: number, a: number, b: number) => clamp01((local - a) / (b - a));

/**
 * One gesture moves one stage, however long the gesture is: a wheel or
 * trackpad scroll, a swipe, an arrow key, Page Up/Down or Space. The page
 * itself does not scroll. A wheel gesture starts after a quiet moment, on a
 * change of direction, or when a new swipe lands on the fading inertia of
 * the last one. Trackpad deltas jump from event to event, so that last case
 * reads their average over the last 100 ms: a new swipe lifts it well above
 * the lowest point it fell to. Every other event belongs to the gesture
 * already counted. A stage reached going down plays on its own timeline;
 * going up, it is shown finished.
 */
const STEP_PAUSE = 650;
const GESTURE_GAP = 220;
/** After a step, the swipe's own build-up is not a trough to rise from. */
const ATTACK = 300;

function useStory() {
  const [play, setPlay] = useState({ index: 0, local: 0, forward: true });
  const { index, forward } = play;
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    let lastStep = -Infinity, lastWheel = -Infinity, lastDir = 0, trough = Infinity, touchY: number | null = null;
    let recent: { at: number; size: number }[] = [];
    const go = (dir: 1 | -1) => {
      setPlay((p) => {
        const next = Math.max(0, Math.min(STAGES.length - 1, p.index + dir));
        return next === p.index ? p : { index: next, local: dir > 0 ? 0 : 1, forward: dir > 0 };
      });
    };
    const step = (dir: 1 | -1, now: number) => {
      if (now - lastStep < STEP_PAUSE) return false;
      lastStep = now;
      trough = Infinity;
      go(dir);
      return true;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      const size = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1);
      if (size < 1) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const quiet = now - lastWheel > GESTURE_GAP;
      if (quiet) recent = [];
      recent = recent.filter((r) => now - r.at < 100);
      recent.push({ at: now, size });
      const smooth = recent.reduce((sum, r) => sum + r.size, 0) / recent.length;
      // Only a clear change of direction counts; tiny reversed deltas are noise.
      const turned = dir !== lastDir && size >= 4;
      const rose = now - lastStep > STEP_PAUSE && trough < Infinity && smooth > Math.max(trough * 3, trough + 25);
      lastWheel = now;
      if (size >= 4) lastDir = dir;
      if ((quiet || turned || rose) && step(dir, now)) return;
      if (now - lastStep > ATTACK) trough = Math.min(trough, smooth);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,button,a,[role=radio]")) return;
      const dir = ["ArrowDown", "PageDown", " "].includes(e.key) ? 1 : ["ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      step(dir, performance.now());
    };
    const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY; };
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return;
      const dy = touchY - e.changedTouches[0].clientY;
      touchY = null;
      if (Math.abs(dy) > 40) step(dy > 0 ? 1 : -1, performance.now());
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  useEffect(() => {
    if (reduce || !forward) return;
    const start = performance.now();
    const duration = DURATION[STAGES[index]] * 1000;
    let raf = 0;
    const tick = (now: number) => {
      const local = Math.round(clamp01((now - start) / duration) * 400) / 400;
      setPlay((p) => (p.index !== index || p.local === local ? p : { ...p, local }));
      if (local < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, forward, reduce]);

  const goTo = (next: number) =>
    setPlay((p) => (next === p.index ? p : { index: next, local: next > p.index ? 0 : 1, forward: next > p.index }));
  return { index, stage: STAGES[index], local: reduce ? 1 : play.local, goTo };
}

export default function LandingPage() {
  const { t, lang, setLang } = useApp();
  const reduce = useReducedMotion() ?? false;
  const names = useMemo(() => makeNames(meta, lang), [lang]);
  const { index, stage, local: l, goTo } = useStory();

  useEffect(() => { document.title = t("landing.pageTitle"); }, [t]);

  // What the Globe shows in each stage.
  const approved = stage === "approve" && l >= 0.6;
  const shown = stage === "approve" ? (approved ? afterApproval : answer) : answer;
  const withAnswer = stage === "engine" || stage === "why" || stage === "pitch" || stage === "approve";
  const detail = stage === "why" || stage === "pitch";
  const activeId = detail ? focus.id : withAnswer ? shown.opportunities[0]?.id ?? null : null;
  const active = shown.opportunities.find((o) => o.id === activeId);
  const net = stage === "interpret" || stage === "pitch";

  return (
    <>
      <Backdrop divisionIndex={withAnswer && active ? divisionIndexOf(meta, active.members[0].divisionId) : null} globe />
      <TopBar t={t} lang={lang} setLang={setLang} />
      <SectionRail t={t} index={index} goTo={goTo} />
      <main>
          <div className="fixed inset-0 h-svh overflow-hidden">
            <div className="grid h-full grid-rows-[44%_1fr] pt-14 lg:grid-cols-[minmax(400px,480px)_1fr] lg:grid-rows-1">
              {/* The stage: the Globe of the app, the Composer and the model. */}
              <div className="relative min-h-0 lg:order-2">
                {withAnswer && (
                  <div className="absolute inset-x-6 top-4 z-10 flex flex-col items-center text-center lg:top-8">
                    <div className="globe-caption text-text-muted">{names.enumLabel("anchorType", answer.anchor!.type)}</div>
                    <h2 className="mt-2 max-w-full truncate text-lg font-semibold lg:text-xl">{answer.anchor!.name}</h2>
                    <span className="mt-3 size-3 rounded-full border border-text bg-stage ring-4 ring-mark" />
                  </div>
                )}
                <motion.div
                  className="absolute inset-x-0 top-20 bottom-4 lg:top-28 lg:bottom-28"
                  animate={{ opacity: net ? 0.16 : 1, scale: stage === "hero" || stage === "close" ? 1.06 : 1 }}
                  transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
                >
                  <LandingGlobe meta={meta} names={names} t={t}
                    answer={withAnswer ? shown : null} activeId={activeId} detail={detail}
                    turning={!withAnswer} />
                </motion.div>
                <AnimatePresence>
                  {net && (
                    <motion.div key={stage} className="absolute inset-0 z-10 grid place-items-center px-4 pt-16 pb-24 lg:px-12 lg:pb-40"
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      transition={{ duration: reduce ? 0 : 0.4 }}>
                      {stage === "interpret"
                        ? <InterpretNet t={t} names={names} local={l} />
                        : <PitchNet t={t} names={names} local={l} />}
                    </motion.div>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {(stage === "ask" || stage === "interpret") && (
                    <motion.div className={`absolute inset-x-4 bottom-3 z-20 flex justify-center lg:bottom-10 ${stage === "interpret" ? "max-lg:hidden" : ""}`}
                      initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                      transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}>
                      <ComposerReplay t={t} names={names} lang={lang}
                        typed={stage === "ask" ? span(l, 0.05, 0.6) : 1}
                        chips={stage === "interpret" ? span(l, 0.62, 0.82) : 0} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* The story: what happens, in words, with the piece of the app that shows it. */}
              <div className="relative min-h-0 px-4 pt-4 lg:order-1 lg:px-10 lg:pt-12">
                <AnimatePresence mode="wait">
                  <motion.div key={stage} className="flex h-full flex-col"
                    initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduce ? 0 : -12 }}
                    transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}>
                    <StoryPanel stage={stage} local={l} t={t} names={names} approved={approved} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
      </main>
    </>
  );
}

function TopBar({ t, lang, setLang }: { t: Translate; lang: "ro" | "en"; setLang: (l: "ro" | "en") => void }) {
  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div className="flex h-14 items-center justify-between gap-4 px-4 lg:px-10">
        <span className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight">
          <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-[28deg]" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="18" cy="18" r="13" />
            <ellipse cx="18" cy="18" rx="6" ry="13" />
            <ellipse cx="18" cy="18" rx="17" ry="5" />
            <circle cx="18" cy="18" r="2" fill="currentColor" />
          </svg>
          {t("nav.product")}
        </span>
        <div className="flex shrink-0 items-center gap-3">
          <SegmentedControl label={t("nav.language")} value={lang} onChange={setLang}
            options={[{ value: "ro", label: t("nav.langRo") }, { value: "en", label: t("nav.langEn") }]} />
          <Link href="/app" className="focus-ring hidden h-9 items-center rounded-control bg-text px-4 text-xs font-medium text-text-on-light md:inline-flex">
            {t("landing.open")}
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Where the story is: one tick per section, the current one longer and named. */
function SectionRail({ t, index, goTo }: { t: Translate; index: number; goTo: (index: number) => void }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <nav aria-label={t("landing.sections")} className="fixed top-1/2 right-3 z-40 -translate-y-1/2 lg:right-6">
      <ol className="flex flex-col items-end">
        {STAGES.map((s, i) => {
          const on = i === index;
          return (
            <li key={s}>
              <button type="button" onClick={() => goTo(i)} aria-current={on ? "step" : undefined} aria-label={t(`landing.section.${s}`)}
                className="focus-ring group flex h-7 items-center justify-end gap-3 rounded-control pl-2">
                <span className={`hidden text-xs whitespace-nowrap transition-[opacity,transform] duration-200 ease-out lg:inline ${
                  on ? "translate-x-0 text-text opacity-100" : "translate-x-1 text-text-muted opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
                }`}>
                  <span className="tabular mr-2 text-text-subtle">{String(i + 1).padStart(2, "0")}</span>
                  {t(`landing.section.${s}`)}
                </span>
                <motion.span
                  className="block h-0.5 rounded-full"
                  initial={false}
                  animate={{ width: on ? 28 : 12, backgroundColor: on ? "var(--color-text)" : i < index ? "var(--color-text-muted)" : "var(--color-line-strong)" }}
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 32, mass: 0.9 }}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The words of a step. Alone (no piece of the app beside it), it is larger and centred. */
function StepHead({ n, tag, title, body, solo = false }: { n: number; tag?: string; title: string; body: ReactNode; solo?: boolean }) {
  return (
    <div className={solo ? "flex h-full flex-col lg:justify-center lg:pb-24" : "shrink-0"}>
      <div className="globe-caption flex items-center gap-3 text-text-muted">
        <span className="tabular">{String(n).padStart(2, "0")}</span>
        {tag && <span className="rounded-full border border-line-strong px-2 py-0.5 tracking-[0.1em]">{tag}</span>}
      </div>
      <h2 className={`mt-3 text-xl font-semibold ${solo ? "lg:mt-4 lg:text-(length:--globe-display) lg:leading-[1.05] lg:tracking-tight" : ""}`}>{title}</h2>
      <p className={`mt-3 max-w-md text-base text-text-muted max-lg:line-clamp-2 ${solo ? "lg:mt-6 lg:text-md" : ""}`}>{body}</p>
    </div>
  );
}

function StoryPanel({ stage, local, t, names, approved }: { stage: Stage; local: number; t: Translate; names: Names; approved: boolean }) {
  const n = STEPS.indexOf(stage as (typeof STEPS)[number]) + 1;
  switch (stage) {
    case "hero":
      return <Hero t={t} />;
    case "ask":
      return <StepHead solo n={n} title={t("landing.ask.title")} body={t("landing.ask.body")} />;
    case "interpret":
      return <StepHead solo n={n} tag={t("landing.interpret.tag")} title={t("landing.interpret.title")} body={t("landing.interpret.body")} />;
    case "engine":
      return (
        <>
          <StepHead n={n} tag={t("landing.engine.tag")} title={t("landing.engine.title")} body={t("landing.engine.body")} />
          <ResultRows list={answer.opportunities} count={Math.ceil(span(local, 0, 0.5) * 5)} t={t} names={names} />
        </>
      );
    case "why":
      return (
        <>
          <StepHead n={n} title={t("landing.why.title")}
            body={t("landing.why.body", { name: names.talent(focus.connectionPaths[0].fromId), via: names.talent(focus.connectionPaths[0].viaTalentId ?? ""), anchor: answer.anchor!.name })} />
          <WhyPanel local={local} t={t} names={names} />
        </>
      );
    case "pitch":
      return (
        <>
          <StepHead n={n} tag={t("landing.pitch.tag")} title={t("landing.pitch.title")} body={t("landing.pitch.body")} />
          <PitchCard local={local} t={t} names={names} />
        </>
      );
    case "approve":
      return (
        <>
          <StepHead n={n} tag={t("landing.approve.tag")} title={t("landing.approve.title")} body={t("landing.approve.body")} />
          <ApprovePanel local={local} t={t} names={names} approved={approved} />
        </>
      );
    case "close":
      return <Close t={t} />;
  }
}

function Hero({ t }: { t: Translate }) {
  const counts = [
    [meta.talents.length, t("landing.countTalents")],
    [meta.projects.length, t("landing.countProjects")],
    [meta.brands.length, t("landing.countBrands")],
  ] as const;
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-24">
      <div className="globe-caption text-text-muted">{t("landing.eyebrow")}</div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight lg:text-(length:--globe-display) lg:leading-[1.02]">
        {t("landing.headline")}
      </h1>
      <p className="mt-4 max-w-md text-base text-text-muted lg:mt-6 lg:text-md">{t("landing.sub")}</p>
      <dl className="mt-6 flex gap-6 lg:mt-8">
        {counts.map(([value, label]) => (
          <div key={label} className="flex flex-col">
            <dt className="order-2 text-xs text-text-subtle">{label}</dt>
            <dd className="tabular order-1 text-lg font-semibold lg:text-xl"><ScoreCount value={value} /></dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <Link href="/app" className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.enter")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
        <span className="flex items-center gap-2 text-xs text-text-muted max-lg:hidden">
          <ArrowDown aria-hidden className="size-4 animate-bounce" />
          {t("landing.scroll")}
        </span>
      </div>
    </div>
  );
}

/** A count that rises once when it appears. */
function ScoreCount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      el.textContent = String(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <span ref={ref}>{value}</span>;
}

function ComposerReplay({ t, names, lang, typed, chips }: { t: Translate; names: Names; lang: "ro" | "en"; typed: number; chips: number }) {
  const question = snapshot.question[lang];
  const shown = question.slice(0, Math.round(typed * question.length));
  const list = chipsFor(answer.query, meta, names, t);
  return (
    <div className="glass w-full max-w-2xl rounded-composer p-2">
      <div className="flex items-center gap-3 pl-3">
        <p className="min-h-11 flex-1 py-2.5 text-md">
          {shown}
          {typed < 1 && <span aria-hidden className="ml-0.5 inline-block h-5 w-px translate-y-1 animate-pulse bg-text" />}
          {!shown && <span className="text-text-subtle">{t("ask.homePlaceholder")}</span>}
        </p>
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${typed >= 1 ? "bg-text text-text-on-light" : "bg-raised text-text-subtle"}`}>
          <ArrowUp className="size-4" />
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5 overflow-hidden px-1 transition-[max-height,padding] duration-300" style={{ maxHeight: chips > 0 ? 120 : 0, paddingTop: chips > 0 ? 8 : 0 }}>
        {list.map((c, i) => (
          <motion.span key={c.field} initial={false} animate={{ opacity: chips * list.length > i ? 1 : 0, y: chips * list.length > i ? 0 : 6 }} transition={{ duration: 0.24, ease: EASE }}>
            <FilterChip label={c.label} value={c.value} removeLabel="" />
          </motion.span>
        ))}
      </div>
    </div>
  );
}

function InterpretNet({ t, names, local }: { t: Translate; names: Names; local: number }) {
  const chips = chipsFor(answer.query, meta, names, t);
  const short = (s: string) => (s.length > 26 ? s.slice(0, 25) + "…" : s);
  return (
    <div className="aspect-[720/380] w-full max-w-3xl">
      <NeuralNet label={t("landing.interpret.net")} live progress={span(local, 0.05, 0.7)}
        inputs={t("landing.interpret.tokens").split("|")}
        outputs={chips.map((c) => short(c.value))} />
    </div>
  );
}

function PitchNet({ t, names, local }: { t: Translate; names: Names; local: number }) {
  const path = focus.connectionPaths[0];
  const facts = [
    names.talent(path.fromId),
    names.talent(path.viaTalentId ?? ""),
    names.talent(path.toId),
    ...path.projectIds.map((id) => names.project(id)),
    names.enumLabel("platform", "youtube"),
  ].map((s) => (s.length > 22 ? s.slice(0, 21) + "…" : s));
  return (
    <div className="aspect-[720/380] w-full max-w-3xl">
      <NeuralNet label={t("landing.pitch.net")} live progress={span(local, 0.0, 0.45)}
        inputs={facts} outputs={[t("landing.pitch.outTitle"), t("landing.pitch.outText")]} />
    </div>
  );
}

function ResultRows({ list, count, t, names, note }: { list: Opportunity[]; count: number; t: Translate; names: Names; note?: string }) {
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
}

function WhyPanel({ local, t, names }: { local: number; t: Translate; names: Names }) {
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

function PitchCard({ local, t, names }: { local: number; t: Translate; names: Names }) {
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

function ApprovePanel({ local, t, names, approved }: { local: number; t: Translate; names: Names; approved: boolean }) {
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
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}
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

function Close({ t }: { t: Translate }) {
  const lines = [t("landing.close.line1"), t("landing.close.line2"), t("landing.close.line3")];
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-24">
      <h2 className="text-xl font-semibold tracking-tight lg:text-(length:--globe-display) lg:leading-[1.05]">
        {lines.map((line, i) => (
          <motion.span key={i} className={`block ${i === 2 ? "text-text" : "text-text-muted"}`}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.12 * i, ease: EASE }}>
            {line}
          </motion.span>
        ))}
      </h2>
      <p className="mt-6 max-w-md text-base text-text-muted">{t("landing.close.facts")}</p>
      <div className="mt-8">
        <Link href="/app" className="focus-ring inline-flex h-11 items-center rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.open")}
        </Link>
      </div>
      <p className="mt-8 max-w-md text-xs text-text-subtle">{t("landing.close.data")} {t("landing.snapshot")}.</p>
    </div>
  );
}
