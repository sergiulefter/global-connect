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
import { catalogue, type Catalogue } from "@/components/globe-map";
import { divisionIndexOf } from "@/components/OpportunityCard";
import { edgeOf } from "@/components/compare";
import { ScoreMark } from "@/components/ScoreMark";
import { SegmentedControl } from "@/components/SegmentedControl";
import { chipsFor } from "@/components/query-chips";
import { divisionVar } from "@/components/division";
import snapshot from "./snapshot.json";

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

const STEPS = ["ask", "engine", "why", "pitch", "approve"] as const;
const STAGES = ["hero", ...STEPS, "close"] as const;
type Stage = (typeof STAGES)[number];
const EASE = [0.22, 1, 0.36, 1] as const;

/** How long each stage plays once it is reached, in seconds. */
const DURATION: Record<Stage, number> = { hero: 1, ask: 5.4, engine: 2.4, why: 3.4, pitch: 4.6, approve: 4.4, close: 1 };

const clamp01 = (u: number) => Math.max(0, Math.min(1, u));

/*
  What the model reads, as real Project → Talent links of the Globe.
  The question: the Anchor, NIBIRU, and the people of its shows, lit in a
  wave that spreads out from NIBIRU. The Pitch: the Connection Path of the
  card, the one "Drumul" shows, kept lit while the camera goes in.
*/
const anchorId = answer.anchor!.id;
const READ_QUESTION: [string, string][] = meta.projects
  .filter((p) => p.id === anchorId || p.parentId === anchorId)
  .flatMap((p) => p.talentIds.map((id): [string, string] => [p.id, id]));
const READ_CARD: [string, string][] = (() => {
  const path = focus.connectionPaths[0];
  const ids = [path.fromId, ...(path.viaTalentId ? [path.viaTalentId] : []), path.toId];
  return path.projectIds.flatMap((project, i): [string, string][] => [[project, ids[i]], [project, ids[i + 1]]]);
})();
/** Where the camera goes: towards NIBIRU for the question, towards the people of the path for the Pitch. */
const DIVE_QUESTION = { depth: 2.4, towards: [anchorId] };
const DIVE_CARD = { depth: 2, towards: [...new Set(READ_CARD.map(([, talent]) => talent))] };
/** How many of the question's links light up: the ones around NIBIRU, in view once the camera is inside. */
const WAVE = 48;
/** The question's links, nearest to the Anchor on the Globe first. */
function waveFrom(map: Catalogue): [string, string][] {
  const at = new Map(map.markers.map((m) => [m.id, m]));
  const origin = at.get(anchorId)!;
  const distance = ([project]: [string, string]) => {
    const m = at.get(project)!;
    return Math.hypot(m.x - origin.x, m.y - origin.y, m.z - origin.z);
  };
  return [...READ_QUESTION].sort((a, b) => distance(a) - distance(b)).slice(0, WAVE);
}
/**
 * The links lit at a moment of a stage where the model works. An empty list
 * still counts: from the first frame inside, the other links stay quiet.
 */
function glowAt(stage: Stage, local: number, wave: [string, string][]): [string, string][] {
  if (stage === "pitch") return READ_CARD;
  return wave.slice(0, Math.ceil(span(local, 0.3, 0.95) * wave.length));
}
/*
  The size of the gap, computed from the data on this page: of all pairs of
  the group's own Talents, how many share no Project, and how many of those
  already have someone in common (a Talent who shares a Project with each:
  distance 2, as the Engine counts it).
*/
const GAP = (() => {
  const circle = new Map<string, Set<string>>();
  for (const p of meta.projects) {
    for (const a of p.talentIds) for (const b of p.talentIds) if (a !== b) circle.set(a, (circle.get(a) ?? new Set<string>()).add(b));
  }
  const own = meta.talents.filter((x) => !x.isExternal).map((x) => x.id);
  let pairs = 0, apart = 0, bridged = 0;
  own.forEach((a, i) => own.slice(i + 1).forEach((b) => {
    pairs++;
    const ofA = circle.get(a) ?? new Set<string>(), ofB = circle.get(b) ?? new Set<string>();
    if (ofA.has(b)) return;
    apart++;
    if ([...ofA].some((id) => ofB.has(id))) bridged++;
  }));
  return { apartShare: Math.round((apart / pairs) * 100), bridged };
})();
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
  const wave = useMemo(() => waveFrom(catalogue(meta, names, t)), [names, t]);

  // What the Globe shows in each stage.
  const approved = (stage === "approve" && l >= 0.6) || stage === "close";
  const shown = approved ? afterApproval : answer;
  const withAnswer = stage === "engine" || stage === "why" || stage === "pitch" || stage === "approve" || stage === "close";
  const detail = stage === "why";
  const activeId = stage === "why" || stage === "pitch" ? focus.id : withAnswer ? shown.opportunities[0]?.id ?? null : null;
  const active = shown.opportunities.find((o) => o.id === activeId);
  // While the model works, the camera is inside the Globe: no answer, the real links it reads light up.
  const net = stage === "ask" || stage === "pitch";
  // The question types itself, then the model reads it, then its filters land in the Composer.
  const typed = stage === "ask" ? span(l, 0.02, 0.32) : 1;

  return (
    <>
      <Backdrop divisionIndex={withAnswer && active ? divisionIndexOf(meta, active.members[0].divisionId) : null} globe />
      <TopBar t={t} lang={lang} setLang={setLang} />
      <SectionRail t={t} index={index} goTo={goTo} quiet={net} />
      <main>
          <div className="fixed inset-0 h-svh overflow-hidden">
            <div className="grid h-full grid-rows-[44%_1fr] pt-14 lg:grid-cols-[minmax(460px,44%)_1fr] lg:grid-rows-1">
              {/* The stage: the Globe of the app, the Composer and the model. */}
              <div className="relative min-h-0 lg:order-2">
                {withAnswer && !net && (
                  <div className="absolute inset-x-6 top-4 z-10 flex flex-col items-center text-center lg:top-8">
                    <div className="globe-caption text-text-muted">{names.enumLabel("anchorType", answer.anchor!.type)}</div>
                    <h2 className="mt-2 max-w-full truncate text-lg font-semibold lg:text-xl">{answer.anchor!.name}</h2>
                    <span className="mt-3 size-3 rounded-full border border-text bg-stage ring-4 ring-mark" />
                  </div>
                )}
                {/* Inside the Globe, a round vignette replaces the square edges of the canvas. */}
                <motion.div
                  className="absolute inset-x-0 top-20 bottom-4 lg:top-28 lg:bottom-28"
                  style={{ maskImage: "radial-gradient(ellipse var(--reach) var(--reach) at 50% 51%, #000 var(--solid), transparent 100%)" }}
                  initial={false}
                  animate={{
                    scale: stage === "hero" || stage === "close" ? 1.06 : 1,
                    "--reach": net ? "52%" : "75%",
                    "--solid": net ? "35%" : "100%",
                  }}
                  transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
                >
                  <LandingGlobe meta={meta} names={names} t={t}
                    answer={withAnswer && !net ? shown : null} activeId={activeId} detail={detail}
                    turning={!withAnswer} dive={stage === "ask" ? DIVE_QUESTION : stage === "pitch" ? DIVE_CARD : null} glow={net ? glowAt(stage, l, wave) : undefined}
                    named={stage === "ask" ? [anchorId] : stage === "pitch" ? DIVE_CARD.towards : undefined} />
                </motion.div>
                <AnimatePresence>
                  {stage === "ask" && (
                    <motion.div className="absolute inset-x-4 bottom-3 z-20 flex justify-center lg:bottom-10"
                      initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                      transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}>
                      <ComposerReplay t={t} names={names} lang={lang} typed={typed} chips={span(l, 0.84, 0.97)} />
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
          <Link href="/" className="focus-ring hidden h-9 items-center rounded-control bg-text px-4 text-xs font-medium text-text-on-light md:inline-flex">
            {t("landing.open")}
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Where the story is: one tick per section, the current one longer and named. Quiet: the name only on hover, so it never covers the model's network. */
function SectionRail({ t, index, goTo, quiet }: { t: Translate; index: number; goTo: (index: number) => void; quiet: boolean }) {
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
                  on && !quiet ? "translate-x-0 text-text opacity-100" : on ? "translate-x-0 text-text opacity-0 group-hover:opacity-100" : "translate-x-1 text-text-muted opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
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
function StepHead({ n, title, body, solo = false }: { n: number; title: string; body: ReactNode; solo?: boolean }) {
  return (
    <div className={solo ? "flex h-full flex-col lg:justify-center lg:pb-24" : "shrink-0"}>
      <div className="globe-caption tabular text-text-muted">{String(n).padStart(2, "0")}</div>
      <h2 className={`mt-3 text-xl font-semibold text-balance ${solo ? "lg:mt-4 lg:text-(length:--globe-display) lg:leading-[1.05] lg:tracking-tight" : "lg:text-2xl lg:tracking-tight"}`}>{title}</h2>
      <p className={`mt-3 max-w-lg text-base text-pretty text-text-muted max-lg:line-clamp-3 ${solo ? "lg:mt-6 lg:text-md" : ""}`}>{body}</p>
    </div>
  );
}

function StoryPanel({ stage, local, t, names, approved }: { stage: Stage; local: number; t: Translate; names: Names; approved: boolean }) {
  const n = STEPS.indexOf(stage as (typeof STEPS)[number]) + 1;
  const path = focus.connectionPaths[0];
  switch (stage) {
    case "hero":
      return <Hero t={t} />;
    case "ask":
      return <StepHead solo n={n} title={t("landing.ask.title")} body={t("landing.ask.body")} />;
    case "engine":
      return (
        <>
          <StepHead n={n} title={t("landing.engine.title")} body={t("landing.engine.body")} />
          <ResultRows list={answer.opportunities} count={Math.ceil(span(local, 0, 0.5) * 5)} t={t} names={names} />
        </>
      );
    case "why": {
      const count = meta.projects.filter((p) => p.parentId === answer.anchor!.id && p.talentIds.includes(path.toId)).length;
      return (
        <>
          <StepHead n={n} title={t("landing.why.title")}
            body={t("landing.why.body", { name: names.talent(path.fromId), via: names.talent(path.viaTalentId ?? ""), to: names.talent(path.toId), anchor: answer.anchor!.name, count })} />
          <WhyPanel local={local} t={t} names={names} />
        </>
      );
    }
    case "pitch":
      return (
        <>
          <StepHead n={n} title={t("landing.pitch.title")} body={t("landing.pitch.body")} />
          <PitchCard local={local} t={t} names={names} />
        </>
      );
    case "approve":
      return (
        <>
          <StepHead n={n} title={t("landing.approve.title")} body={t("landing.approve.body", { name: names.talent(snapshot.unavailableId) })} />
          <ApprovePanel local={local} t={t} names={names} approved={approved} />
        </>
      );
    case "close":
      return <Close t={t} />;
  }
}

function Hero({ t }: { t: Translate }) {
  const stats = [
    [GAP.apartShare, "%", t("landing.stat.apart")],
    [GAP.bridged, "", t("landing.stat.bridged")],
  ] as const;
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-16">
      <h1 className="text-xl font-semibold tracking-tight text-balance lg:text-(length:--globe-display) lg:leading-[1.02]">
        {t("landing.headline")}
      </h1>
      <dl className="mt-8 grid max-w-2xl grid-cols-2 gap-8 lg:mt-10">
        {stats.map(([value, unit, label]) => (
          <div key={label} className="flex flex-col">
            <dt className="order-2 mt-1 text-xs text-text-muted">{label}</dt>
            <dd className="tabular order-1 text-xl font-semibold lg:text-2xl"><ScoreCount value={value} />{unit}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-xl text-base text-text-muted lg:text-md">{t("landing.sub")}</p>
      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
        <Link href="/" className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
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

function ResultRows({ list, count, t, names, note, markedId }: { list: Opportunity[]; count: number; t: Translate; names: Names; note?: string; markedId?: string }) {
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
}

function WhyPanel({ local, t, names }: { local: number; t: Translate; names: Names }) {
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
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}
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

function Close({ t }: { t: Translate }) {
  const gains = [t("landing.close.gain1"), t("landing.close.gain2"), t("landing.close.gain3")];
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-16">
      <h2 className="text-xl font-semibold tracking-tight lg:text-(length:--globe-display) lg:leading-[1.05]">
        {[t("landing.close.line1"), t("landing.close.line2")].map((line, i) => (
          <motion.span key={i} className={`block ${i === 0 ? "text-text-muted" : "text-text"}`}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.12 * i, ease: EASE }}>
            {line}
          </motion.span>
        ))}
      </h2>
      <ul className="mt-10 flex max-w-xl flex-col gap-3">
        {gains.map((p, i) => (
          <motion.li key={i} className="flex gap-3 text-base text-text-muted"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.36, delay: 0.3 + 0.1 * i, ease: EASE }}>
            <Check aria-hidden className="mt-1 size-4 shrink-0 text-text" />
            {p}
          </motion.li>
        ))}
      </ul>
      <div className="mt-8">
        <Link href="/" className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.close.cta")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
      <p className="mt-10 max-w-xl text-xs text-text-subtle">{t("landing.close.data")} {t("landing.snapshot")}.</p>
    </div>
  );
}
