import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { ArrowDown, ArrowRight, Search } from "lucide-react";
import { memo, useEffect, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { SegmentedControl } from "./SegmentedControl";
import { EXAMPLES, focus } from "./landing-story";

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
          <AppLink className="focus-ring hidden h-9 items-center rounded-control bg-text px-4 text-xs font-medium text-text-on-light md:inline-flex">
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
    <div aria-hidden className="absolute inset-x-4 bottom-3 flex justify-center lg:bottom-10">
      <div className="glass flex min-h-16 w-full max-w-xl items-center gap-3 rounded-composer px-4 py-2 text-base lg:text-md">
        <Search className="size-4 shrink-0 text-text-muted" />
        <span className="motion-reduce:hidden">
          {question.slice(0, length)}
          <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 bg-text" />
        </span>
        <span className="hidden motion-reduce:inline">{t("landing.examples.facts.question")}</span>
      </div>
    </div>
  );
}

export function Hero({ t }: { t: Translate }) {
  const path = focus.connectionPaths[0];
  return (
    <div className="flex h-full flex-col lg:justify-center lg:pb-16">
      <h1 className="text-xl font-semibold tracking-tight text-balance lg:text-(length:--globe-display) lg:leading-[1.02]">
        {t("landing.headline")}
      </h1>
      <p className="mt-4 max-w-xl text-base text-pretty text-text-muted lg:mt-6 lg:text-md">{t("landing.sub")}</p>
      <p className="mt-4 flex max-w-md items-center gap-4 text-base text-text-muted lg:mt-8">
        <span className="tabular text-2xl font-semibold text-text lg:text-(length:--globe-display)">
          {path.distance}
        </span>
        {t("landing.stat.path")}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4 lg:mt-10">
        <AppLink className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.open")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </AppLink>
        <span className="flex items-center gap-2 text-xs text-text-muted max-lg:hidden">
          <ArrowDown aria-hidden className="size-4 motion-safe:animate-bounce" />
          {t("landing.scroll")}
        </span>
      </div>
    </div>
  );
}
