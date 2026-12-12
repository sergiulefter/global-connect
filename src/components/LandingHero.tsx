import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { SegmentedControl } from "./SegmentedControl";
import { meta } from "./landing-story";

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

export function Hero({ t }: { t: Translate }) {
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
      <div className="mt-8 max-lg:[@media(max-height:700px)]:mt-3 flex flex-wrap items-center gap-x-6 gap-y-4">
        <AppLink className="focus-ring group inline-flex h-11 items-center gap-2 rounded-control bg-text px-5 text-base font-medium text-text-on-light">
          {t("landing.enter")}
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </AppLink>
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
