import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { ArrowRight, ChevronRight, Search } from "lucide-react";
import { memo, useEffect, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { SegmentedControl } from "./SegmentedControl";
import { EXAMPLES, unpairedPercent } from "./landing-story";

// Leave bandwidth to the Globe until the visitor approaches a link to Ask.
export function AppLink({ className, children }: { className: string; children: ReactNode }) {
  const [intent, setIntent] = useState(false);
  const prepare = () => setIntent(true);
  return (
    <Link href="/app" className={className} prefetch={intent ? null : false}
      onMouseEnter={prepare} onFocus={prepare} onTouchStart={prepare}>
      {children}
    </Link>
  );
}

export const TopBar = memo(function TopBar({ t, lang, setLang }: { t: Translate; lang: "ro" | "en"; setLang: (l: "ro" | "en") => void }) {
  return (
    <header className="relative z-10 shrink-0">
      <div className="flex h-14 items-center justify-between gap-2 lg:h-20">
        <span className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight lg:text-md">
          <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-[28deg] lg:size-9" fill="none" stroke="currentColor" strokeWidth="1.5">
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
          <AppLink className="focus-ring hidden h-10 items-center rounded-control border border-line-strong px-4 text-xs font-medium hover:bg-mark md:inline-flex">
            {t("landing.open")}
          </AppLink>
        </div>
      </div>
    </header>
  );
});

/** Static examples only. Keep typing updates local to the preview, away from the Globe. */
export function QuestionPreview({ t }: { t: Translate }) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(0);
  const question = t(`landing.examples.${EXAMPLES[index]}.question`);
  useEffect(() => {
    if (reduce) return;
    const complete = length >= question.length;
    const timer = setTimeout(() => {
      if (complete) {
        setIndex((i) => (i + 1) % EXAMPLES.length);
        setLength(0);
      } else setLength(length + 1);
    }, complete ? 3000 : 38);
    return () => clearTimeout(timer);
  }, [length, question, reduce]);

  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0 flex justify-center lg:bottom-4">
      <div className="glass flex h-16 w-full max-w-xl items-center gap-3 rounded-composer px-4 text-base lg:h-20 lg:px-6 lg:text-md">
        <Search className="size-5 shrink-0 text-text-muted" />
        <span className="motion-reduce:hidden">
          {question.slice(0, length)}
          <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 bg-text" />
        </span>
        <span className="hidden motion-reduce:inline">{t("landing.examples.facts.question")}</span>
      </div>
    </div>
  );
}

export function Hero({ t, onExplore }: { t: Translate; onExplore: () => void }) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-balance lg:text-(length:--globe-display) lg:leading-[1.02]">
        {t("landing.headline")}
      </h1>
      <p className="mt-3 max-w-lg text-base text-pretty text-text-muted lg:mt-6 lg:text-md">{t("landing.sub")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 [@media(max-width:359px)]:gap-x-2 lg:mt-8 lg:gap-x-6">
        <AppLink className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-4 text-base font-medium text-text-on-light [@media(max-width:359px)]:px-3 lg:h-12 lg:px-6">
          {t("landing.open")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </AppLink>
        <button type="button" onClick={onExplore}
          className="focus-ring group inline-flex h-11 items-center gap-1 text-xs font-medium text-text-muted hover:text-text lg:text-base">
          {t("landing.scroll")}
          <ChevronRight aria-hidden className="size-4 [@media(max-width:359px)]:hidden transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      </div>
      <p className="mt-4 flex max-w-lg items-center gap-4 border-t border-line pt-4 text-xs text-pretty text-text-muted lg:mt-12 lg:gap-6 lg:pt-6 lg:text-base">
        <span className="tabular shrink-0 text-xl font-semibold text-text lg:text-2xl">{unpairedPercent}%</span>
        {t("landing.stat.pairs")}
      </p>
    </div>
  );
}
