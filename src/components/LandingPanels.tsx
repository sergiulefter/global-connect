import { AppLink } from "./LandingHero";
import { ArrowRight, Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { memo, type ReactNode } from "react";
import snapshot from "@/app/landing-snapshot.json";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { answer, EASE, EXAMPLES, focus, meta, span, STEPS, type Stage } from "./landing-story";
import { ApprovePanel, PitchCard, ResultRows, WhyPanel } from "./LandingDetails";

export { ComposerReplay } from "./LandingReplay";

/** The words of a step. Alone (no piece of the app beside it), it is larger and centred. */
const StepHead = memo(function StepHead({ t, n, title, body, solo = false }: { t: Translate; n: number; title: string; body: ReactNode; solo?: boolean }) {
  return (
    <div className="landing-step shrink-0">
      <div className="globe-caption tabular text-text-muted">
        <span className="hidden lg:inline">{t("landing.demo")} · </span>
        {String(n).padStart(2, "0")}<span className="hidden text-text-subtle lg:inline"> / {String(STEPS.length).padStart(2, "0")}</span>
      </div>
      <h2 className={`mt-2 text-xl font-semibold text-balance ${solo ? "lg:mt-4 lg:text-(length:--globe-display) lg:leading-[1.05] lg:tracking-tight" : "lg:text-2xl lg:tracking-tight"}`}>{title}</h2>
      <p className={`mt-2 max-w-lg text-base text-pretty text-text-muted ${solo ? "lg:mt-6 lg:text-md" : ""}`}>{body}</p>
    </div>
  );
});

export const StoryPanel = memo(function StoryPanel({ stage, local, t, names, approved, onExample }: { onExample: () => void; stage: Exclude<Stage, "hero">; local: number; t: Translate; names: Names; approved: boolean }) {
  const n = STEPS.indexOf(stage as (typeof STEPS)[number]) + 1;
  const path = focus.connectionPaths[0];
  switch (stage) {
    case "examples":
      return <Examples t={t} onExample={onExample} />;
    case "ask":
      return <StepHead t={t} solo n={n} title={t("landing.ask.title")} body={t("landing.ask.body")} />;
    case "engine":
      return (
        <>
          <StepHead t={t} n={n} title={t("landing.engine.title")} body={t("landing.engine.body")} />
          <ResultRows list={answer.opportunities} count={Math.ceil(span(local, 0, 0.5) * 5)} t={t} names={names} />
        </>
      );
    case "why": {
      const count = meta.projects.filter((p) => p.parentId === answer.anchor!.id && p.title.includes("2026") && p.talentIds.includes(path.toId)).length;
      return (
        <>
          <StepHead t={t} n={n} title={t("landing.why.title")}
            body={t("landing.why.body", { name: names.talent(path.fromId), to: names.talent(path.toId), anchor: answer.anchor!.name, count })} />
          <WhyPanel local={local} t={t} names={names} />
        </>
      );
    }
    case "pitch":
      return (
        <>
          <StepHead t={t} n={n} title={t("landing.pitch.title")} body={t("landing.pitch.body")} />
          <PitchCard local={local} t={t} />
        </>
      );
    case "approve":
      return (
        <>
          <StepHead t={t} n={n} title={t("landing.approve.title")} body={t("landing.approve.body", { name: names.talent(snapshot.unavailableId) })} />
          <ApprovePanel local={local} t={t} names={names} approved={approved} />
        </>
      );
    case "close":
      return <Close t={t} />;
  }
});

function Examples({ t, onExample }: { t: Translate; onExample: () => void }) {
  return (
    <div className="landing-examples flex flex-col">
      <h2 className="text-xl font-semibold text-balance lg:text-2xl lg:tracking-tight">{t("landing.examples.title")}</h2>
      <p className="mt-2 text-base text-text-muted lg:mt-4 lg:text-md">{t("landing.examples.sub")}</p>
      <dl className="mt-4 divide-y divide-line border-y border-line lg:mt-8">
        {EXAMPLES.map((example) => (
          <div key={example} className="py-2 lg:py-4">
            <dt className="text-base font-medium lg:text-md">{t(`landing.examples.${example}.question`)}</dt>
            <dd className="mt-1 flex items-baseline gap-2 text-xs lg:text-base">
              <span className="border-r border-line-strong pr-2 font-medium">{t(`landing.examples.${example}.type`)}</span>
              <span className="text-text-muted">{t(`landing.examples.${example}.line`)}</span>
            </dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={onExample} className="focus-ring mt-2 inline-flex min-h-11 items-center gap-2 self-start text-left text-base font-medium hover:underline lg:mt-4">
        {t("landing.examples.close")} <ArrowRight aria-hidden className="size-4 shrink-0" />
      </button>
    </div>
  );
}

function Close({ t }: { t: Translate }) {
  const reduce = useReducedMotion();
  const gains = [t("landing.close.gain1"), t("landing.close.gain2"), t("landing.close.gain3")];
  return (
    <div className="flex flex-col">
      <h2 className="text-xl font-semibold tracking-tight lg:text-(length:--globe-display) lg:leading-[1.05]">
        {[t("landing.close.line1"), t("landing.close.line2")].map((line, i) => (
          <motion.span key={i} className={`block ${i === 0 ? "text-text-muted" : "text-text"}`}
            initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.12 * i, ease: EASE }}>
            {line}
          </motion.span>
        ))}
      </h2>
      <ul className="mt-4 flex max-w-xl flex-col gap-2 lg:mt-8 lg:gap-3">
        {gains.map((p, i) => (
          <motion.li key={i} className="flex gap-3 text-base text-text-muted"
            initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.36, delay: 0.3 + 0.1 * i, ease: EASE }}>
            <Check aria-hidden className="mt-1 size-4 shrink-0 text-text" />
            {p}
          </motion.li>
        ))}
      </ul>
      <div className="mt-4 lg:mt-8">
        <AppLink className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.close.cta")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </AppLink>
      </div>
      <p className="mt-4 max-w-xl text-xs text-text-subtle lg:mt-8">{t("landing.close.data")}</p>
    </div>
  );
}
