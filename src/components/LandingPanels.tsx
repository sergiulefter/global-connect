import { AppLink } from "./LandingHero";
import { motion, useReducedMotion } from "motion/react";
import { memo, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { answer, EASE, focus, span, STEPS, type Stage } from "./landing-story";
import { ApprovePanel, PitchCard, ResultRows, WhyPanel } from "./LandingDetails";

export { ComposerReplay, InterpretNet, PitchNet } from "./LandingReplay";

/** The words of a step. Alone (no piece of the app beside it), it is larger and centred. */
const StepHead = memo(function StepHead({ n, tag, title, body, solo = false }: { n: number; tag?: string; title: string; body: ReactNode; solo?: boolean }) {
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
});

export const StoryPanel = memo(function StoryPanel({ stage, local, t, names, approved }: { stage: Exclude<Stage, "hero">; local: number; t: Translate; names: Names; approved: boolean }) {
  const n = STEPS.indexOf(stage as (typeof STEPS)[number]) + 1;
  switch (stage) {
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
});

function Close({ t }: { t: Translate }) {
  const reduce = useReducedMotion();
  const lines = [t("landing.close.line1"), t("landing.close.line2"), t("landing.close.line3")];
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-24">
      <h2 className="text-xl font-semibold tracking-tight lg:text-(length:--globe-display) lg:leading-[1.05]">
        {lines.map((line, i) => (
          <motion.span key={i} className={`block ${i === 2 ? "text-text" : "text-text-muted"}`}
            initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.12 * i, ease: EASE }}>
            {line}
          </motion.span>
        ))}
      </h2>
      <p className="mt-6 max-w-md text-base text-text-muted">{t("landing.close.facts")}</p>
      <div className="mt-8">
        <AppLink className="focus-ring inline-flex h-11 items-center rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.open")}
        </AppLink>
      </div>
      <p className="mt-8 max-w-md text-xs text-text-subtle">{t("landing.close.data")} {t("landing.snapshot")}.</p>
    </div>
  );
}
