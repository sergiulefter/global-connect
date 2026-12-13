"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { memo, useEffect, useMemo } from "react";
import { useApp, type Translate } from "@/app/providers";
import { makeNames } from "@/i18n/sentences";
import { Backdrop as StageBackdrop } from "@/components/Backdrop";
import { catalogue } from "@/components/globe-map";
import { LandingGlobe } from "@/components/LandingGlobe";
import { Hero, QuestionPreview, TopBar } from "@/components/LandingHero";
import { afterApproval, answer, DIVE_CARD, DIVE_QUESTION, EASE, focus, meta, READ_CARD, span, STAGES, waveCount, waveFrom } from "@/components/landing-story";
import { useStory } from "@/components/useLandingStory";

const Backdrop = memo(StageBackdrop);

export default function LandingPage() {
  const { t, lang, setLang } = useApp();
  const reduce = useReducedMotion() ?? false;
  const names = useMemo(() => makeNames(meta, lang), [lang]);
  const { index, stage, sections, local, goTo } = useStory();

  useEffect(() => { document.title = t("landing.pageTitle"); }, [t]);
  const map = useMemo(() => catalogue({
    ...meta, brands: [], projects: meta.projects.filter((project) => !project.brandId),
  }, names, t), [names, t]);
  const wave = useMemo(() => waveFrom(map), [map]);
  // Keep the canvas still between link reveals while the Composer types.
  const count = stage === "ask" ? waveCount(local) : 0;
  const glow = useMemo(() => stage === "ask" ? wave.slice(0, count) : stage === "pitch" ? READ_CARD : undefined,
    [stage, wave, count]);

  // What the Globe shows in each stage.
  const approved = (stage === "approve" && local >= 0.6) || stage === "close";
  const shown = approved ? afterApproval : answer;
  const withAnswer = stage === "engine" || stage === "why" || stage === "pitch" || stage === "approve" || stage === "close";
  const detail = stage === "why";
  const activeId = stage === "why" || stage === "pitch" ? focus.id : withAnswer ? shown.opportunities[0]?.id ?? null : null;
  const active = shown.opportunities.find((o) => o.id === activeId);
  // While the model works, the camera is inside the Globe: no answer, the real links it reads light up.
  const net = stage === "ask" || stage === "pitch";
  // The question types itself, then the model reads it, then its filters land in the Composer.
  const typed = stage === "ask" ? span(local, 0.02, 0.32) : 1;

  return (
    <div className="landing-story contents text-base">
      <Backdrop divisionIndex={withAnswer && active ? meta.divisions.findIndex((d) => d.id === active.members[0].divisionId) : null} globe />
      <TopBar t={t} lang={lang} setLang={setLang} />
      <SectionRail t={t} index={index} goTo={goTo} quiet={net} />
      <main className="fixed inset-0 h-svh overflow-hidden">
        <div className={`grid h-full pt-14 lg:grid-cols-[minmax(460px,44%)_1fr] lg:grid-rows-1 ${
          stage === "pitch" ? "max-lg:landing-pitch"
            : stage === "hero" || stage === "ask" ? "grid-rows-[44%_1fr]" : "grid-rows-[clamp(120px,calc(100%_-_416px),44%)_1fr]"
        }`}>
          {/* The stage: the Globe of the app, the Composer and the model. */}
          <div className="landing-visual relative min-h-0 lg:order-2">
            {withAnswer && !net && (
              <div className="absolute inset-x-6 top-4 z-10 flex flex-col items-center text-center lg:top-8">
                <div className="globe-caption text-text-muted">{names.enumLabel("anchorType", answer.anchor!.type)}</div>
                <h2 className="mt-2 max-w-full truncate text-lg font-semibold lg:text-xl">{answer.anchor!.name}</h2>
                <span className="mt-3 size-3 rounded-full border border-text bg-stage ring-4 ring-mark" />
              </div>
            )}
            {/* Inside the Globe, a round vignette replaces the square edges of the canvas. */}
            <motion.div
              className={`absolute inset-x-0 bottom-4 lg:top-28 lg:bottom-28 ${withAnswer && !net ? "top-20" : "top-0"}`}
              style={{ maskImage: "radial-gradient(ellipse var(--reach) var(--reach) at 50% 51%, #000 var(--solid), transparent 100%)" }}
              initial={false}
              animate={{
                scale: stage === "hero" || stage === "close" ? 1.06 : 1,
                "--reach": net ? "52%" : "75%",
                "--solid": net ? "35%" : "100%",
              }}
              transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
            >
              <LandingGlobe map={map}
                answer={withAnswer && !net ? shown : null} activeId={activeId} detail={detail}
                turning={!withAnswer} dive={stage === "ask" ? DIVE_QUESTION : stage === "pitch" ? DIVE_CARD : null}
                glow={glow} />
            </motion.div>
            {stage === "hero" && <QuestionPreview key={lang} t={t} />}
            <AnimatePresence>
              {sections && stage === "ask" && (
                <motion.div className="absolute inset-x-4 bottom-3 z-20 flex justify-center lg:bottom-10"
                  initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                  transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}>
                  <sections.ComposerReplay t={t} names={names} typed={typed} chips={span(local, 0.84, 0.97)} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* The story: what happens, in words, with the piece of the app that shows it. */}
          <div className={`relative min-h-0 px-4 pt-4 lg:order-1 lg:px-10 lg:pt-12 lg:[@media(max-height:800px)]:pt-4 ${stage === "pitch" ? "max-lg:pb-4" : ""}`}>
            <AnimatePresence initial={false} mode="wait">
              <motion.div key={stage} className="landing-panel flex h-full flex-col"
                initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduce ? 0 : -12 }}
                transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}>
                {stage === "hero" || !sections ? <Hero t={t} /> : (
                  <sections.StoryPanel stage={stage} local={stage === "ask" ? 1 : local} t={t} names={names} approved={approved} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Where the story is: one tick per section, the current one longer and named. Quiet: the name only on hover, so it never covers the model's network. */
const SectionRail = memo(function SectionRail({ t, index, goTo, quiet }: { t: Translate; index: number; goTo: (index: number) => void; quiet: boolean }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <nav aria-label={t("landing.sections")} className="fixed top-1/2 right-1 z-40 -translate-y-1/2 lg:right-6">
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
                  className="block h-0.5 origin-right rounded-full max-lg:scale-x-30"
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
});
