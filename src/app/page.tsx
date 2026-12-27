"use client";

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { memo, useEffect, useMemo } from "react";
import { useApp, type Translate } from "@/app/providers";
import { makeNames } from "@/i18n/sentences";
import { Backdrop as StageBackdrop } from "@/components/Backdrop";
import { catalogue } from "@/components/globe-map";
import { LandingGlobe } from "@/components/LandingGlobe";
import { Hero, QuestionPreview, TopBar } from "@/components/LandingHero";
import {
  afterApproval, answer, DIVE_CARD, DIVE_EXAMPLES, DIVE_QUESTION, EASE, EXAMPLE_CREDITS,
  focus, meta, READ_CARD, span, STAGES, waveCount, waveFrom,
} from "@/components/landing-story";
import { useLandingLayout } from "@/components/useLandingLayout";
import { useStory } from "@/components/useLandingStory";

const Backdrop = memo(StageBackdrop);

export default function LandingPage() {
  const { t, lang, setLang } = useApp();
  const reduce = useReducedMotion() ?? false;
  const names = useMemo(() => makeNames(meta, lang), [lang]);
  const { index, stage, sections, local, goTo, viewport } = useStory();

  const { copy, stacked } = useLandingLayout();
  const fade = { duration: reduce ? 0 : 0.28, ease: EASE };

  useEffect(() => { document.title = t("landing.pageTitle"); }, [t]);
  const map = useMemo(() => catalogue({
    ...meta, brands: [], projects: meta.projects.filter((project) => !project.brandId),
  }, names, t), [names, t]);
  const wave = useMemo(() => waveFrom(map), [map]);
  // Keep the canvas still between link reveals while the Composer types.
  const count = stage === "ask" ? waveCount(local) : 0;
  const glow = useMemo(() => {
    if (stage === "examples") return EXAMPLE_CREDITS;
    if (stage === "ask") return wave.slice(0, count);
    if (stage === "pitch") return READ_CARD;
  }, [stage, wave, count]);
  const dive = stage === "examples" ? DIVE_EXAMPLES : stage === "ask" ? DIVE_QUESTION : stage === "pitch" ? DIVE_CARD : null;

  // What the Globe shows in each stage.
  const approved = (stage === "approve" && local >= 0.6) || stage === "close";
  const shown = approved ? afterApproval : answer;
  const withAnswer = stage === "engine" || stage === "why" || stage === "pitch" || stage === "approve" || stage === "close";
  const detail = stage === "why" || stage === "examples";
  const activeId = stage === "why" || stage === "pitch" ? focus.id : withAnswer ? shown.opportunities[0]?.id ?? null : null;
  const active = shown.opportunities.find((o) => o.id === activeId);
  // Inside the Globe, highlight the credits behind the example or the current question.
  const net = dive !== null;
  // The question types itself, then the model reads it, then its filters land in the Composer.
  const typed = stage === "ask" ? span(local, 0.02, 0.32) : 1;

  return (
    <MotionConfig reducedMotion="user" transition={reduce ? { duration: 0 } : undefined}>
      <div className="landing-story fixed inset-x-0 top-0 flex h-dvh flex-col text-base">
        <Backdrop divisionIndex={withAnswer && active ? meta.divisions.findIndex((d) => d.id === active.members[0].divisionId) : null} globe />
        <TopBar t={t} lang={lang} setLang={setLang} />
        <main ref={viewport} className="scrollbar-quiet relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="landing-stage" data-stage={stage}>
            {/* The stage: the Globe of the app, the Composer and the model. */}
            <div className="landing-visual relative min-h-0 overflow-clip lg:order-2">
              {withAnswer && !net && (
                <div className="absolute inset-x-4 top-0 z-10 flex items-center justify-center gap-2 text-center lg:top-4 lg:flex-col">
                  <div className="globe-caption text-text-muted">{names.enumLabel("anchorType", answer.anchor!.type)}</div>
                  <p className="max-w-full truncate text-lg font-semibold lg:text-xl">{answer.anchor!.name}</p>
                  <span className="mt-1 hidden size-3 rounded-full border border-text bg-stage ring-4 ring-mark lg:block" />
                </div>
              )}
              {/* Inside the Globe, a round vignette replaces the square edges of the canvas. */}
              <motion.div
                className={`landing-canvas absolute inset-x-0 bottom-0 ${withAnswer && !net ? "top-8 lg:top-28" : "top-0"}`}
                style={{ maskImage: "radial-gradient(ellipse var(--reach) var(--reach) at 50% 51%, #000 var(--solid), transparent 100%)" }}
                initial={false}
                animate={{
                  "--reach": stage === "examples" ? "55%" : net ? "52%" : "75%",
                  "--solid": stage === "examples" ? "74%" : net ? "35%" : "100%",
                }}
                transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
              >
                <LandingGlobe map={map}
                  answer={withAnswer && !net ? shown : null} activeId={activeId} detail={detail}
                  turning={stage === "hero"} dive={dive} glow={glow} />
              </motion.div>
              {stage === "hero" && <QuestionPreview key={lang} t={t} />}
              <AnimatePresence>
                {sections && stage === "ask" && (
                  <motion.div className="absolute inset-x-0 bottom-1 z-20 flex justify-center lg:bottom-8"
                    initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                    transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}>
                    <sections.ComposerReplay t={t} names={names} typed={typed} chips={span(local, 0.84, 0.97)} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* The story: what happens, in words, with the piece of the app that shows it. */}
            <div ref={copy} className="landing-copy relative min-w-0 lg:order-1">
              <AnimatePresence initial={false} mode={stacked ? "popLayout" : "wait"}>
                <motion.div key={stage} className="landing-panel flex flex-col"
                  initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduce ? 0 : -12, transition: fade }}
                  transition={{ ...fade, delay: stacked ? fade.duration : 0 }}>
                  {stage === "hero" || !sections ? <Hero t={t} onExplore={() => goTo(1)} /> : (
                    <sections.StoryPanel stage={stage} local={stage === "ask" ? 1 : local} t={t} names={names} approved={approved} onExample={() => goTo(2)} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </main>
        <SectionRail t={t} index={index} goTo={goTo} />
      </div>
    </MotionConfig>
  );
}

const SectionRail = memo(function SectionRail({ t, index, goTo }: {
  t: Translate; index: number; goTo: (index: number) => void;
}) {
  const button = "focus-ring grid size-11 shrink-0 place-items-center rounded-full text-text-subtle transition-colors enabled:hover:bg-mark enabled:hover:text-text disabled:cursor-default disabled:opacity-30";
  return (
    <nav aria-label={t("landing.sections")} className="landing-nav flex items-center justify-center">
      <button type="button" className={button} disabled={index === 0} onClick={() => goTo(index - 1)}
        aria-label={t("landing.previous")}>
        <ChevronLeft aria-hidden className="size-5" />
      </button>
      <ol className="flex">
        {STAGES.map((s, i) => (
          <li key={s}>
            <button type="button" onClick={() => goTo(i)} aria-current={i === index ? "step" : undefined}
              aria-label={t(`landing.section.${s}`)}
              className="focus-ring group relative grid place-items-center rounded-control">
              <span aria-hidden className={`landing-marker group-hover:bg-text ${
                i === index ? "bg-text" : i < index ? "bg-text-subtle" : "bg-text-subtle/50"
              }`} />
              <span aria-hidden className="landing-label pointer-events-none absolute whitespace-nowrap rounded-control bg-panel px-3 py-1 text-xs text-text opacity-0 transition-opacity group-focus-visible:opacity-100">
                {t(`landing.section.${s}`)}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className={button} disabled={index === STAGES.length - 1} onClick={() => goTo(index + 1)}
        aria-label={t("landing.next")}>
        <ChevronRight aria-hidden className="size-5" />
      </button>
      <span className="sr-only" aria-live="polite">{t(`landing.section.${STAGES[index]}`)}</span>
    </nav>
  );
});
