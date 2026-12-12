"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { memo, useEffect, useMemo } from "react";
import { useApp, type Translate } from "@/app/providers";
import { makeNames } from "@/i18n/sentences";
import { Backdrop as StageBackdrop } from "@/components/Backdrop";
import { LandingGlobe } from "@/components/LandingGlobe";
import { Hero, TopBar } from "@/components/LandingHero";
import { afterApproval, answer, EASE, focus, meta, span, STAGES } from "@/components/landing-story";
import { useStory } from "@/components/useLandingStory";

const Backdrop = memo(StageBackdrop);

export default function LandingPage() {
  const { t, lang, setLang } = useApp();
  const reduce = useReducedMotion() ?? false;
  const names = useMemo(() => makeNames(meta, lang), [lang]);
  const { index, stage, sections, local, goTo } = useStory();

  useEffect(() => { document.title = t("landing.pageTitle"); }, [t]);

  // What the Globe shows in each stage.
  const approved = stage === "approve" && local >= 0.6;
  const shown = approved ? afterApproval : answer;
  const withAnswer = stage === "engine" || stage === "why" || stage === "pitch" || stage === "approve";
  const detail = stage === "why" || stage === "pitch";
  const active = detail ? focus : withAnswer ? shown.opportunities[0] : null;
  const net = stage === "interpret" || stage === "pitch";

  return (
    <>
      <Backdrop divisionIndex={active ? meta.divisions.findIndex((d) => d.id === active.members[0].divisionId) : null} globe />
      <TopBar t={t} lang={lang} setLang={setLang} />
      <SectionRail t={t} index={index} goTo={goTo} />
      <main className="fixed inset-0 h-svh overflow-hidden">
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
                answer={withAnswer ? shown : null} activeId={active?.id ?? null} detail={detail}
                turning={!withAnswer} />
            </motion.div>
            <AnimatePresence>
              {sections && net && (
                <motion.div key={stage} className="absolute inset-0 z-10 grid place-items-center px-4 pt-16 pb-24 lg:px-12 lg:pb-40"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.4 }}>
                  {stage === "interpret"
                    ? <sections.InterpretNet t={t} names={names} local={Math.min(local, 0.7)} />
                    : <sections.PitchNet t={t} names={names} local={Math.min(local, 0.45)} />}
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {sections && (stage === "ask" || stage === "interpret") && (
                <motion.div className={`absolute inset-x-4 bottom-3 z-20 flex justify-center lg:bottom-10 ${stage === "interpret" ? "max-lg:hidden" : ""}`}
                  initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                  transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}>
                  <sections.ComposerReplay t={t} names={names} lang={lang}
                    typed={stage === "ask" ? span(local, 0.05, 0.6) : 1}
                    chips={stage === "interpret" ? span(local, 0.62, 0.82) : 0} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* The story: what happens, in words, with the piece of the app that shows it. */}
          <div className="relative min-h-0 px-4 pt-4 lg:order-1 lg:px-10 lg:pt-12">
            <AnimatePresence initial={false} mode="wait">
              <motion.div key={stage} className="flex h-full flex-col"
                initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduce ? 0 : -12 }}
                transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}>
                {stage === "hero" || !sections ? <Hero t={t} /> : (
                  <sections.StoryPanel stage={stage} local={stage === "ask" || stage === "interpret" ? 1 : local} t={t} names={names} approved={approved} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </>
  );
}

/** Where the story is: one tick per section, the current one longer and named. */
const SectionRail = memo(function SectionRail({ t, index, goTo }: { t: Translate; index: number; goTo: (index: number) => void }) {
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
});
