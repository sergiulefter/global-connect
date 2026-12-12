"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Lang } from "@/i18n/messages";
import type { Translate } from "@/app/providers";
import { ModelProviderControl } from "./ModelProviderControl";
import { SegmentedControl } from "./SegmentedControl";
import { Switch } from "./Switch";

/**
 * Glass header. Left: product name and nav. Centre (Ask screen): the Query
 * controls; below 1024 px they move to a row under the header. Right: AI
 * Switch and language.
 */
export function Header({
  t,
  lang,
  onLang,
  aiOn,
  onAi,
  pendingCount,
  current,
  center,
}: {
  t: Translate;
  lang: Lang;
  onLang: (lang: Lang) => void;
  aiOn: boolean;
  onAi: (on: boolean) => void;
  pendingCount: number;
  current: "ask" | "edit";
  center?: ReactNode;
}) {
  // Alt + click on the AI Switch shows the choice of model provider, for the team, not for the demo.
  const [showModel, setShowModel] = useState(false);

  const navItem = (href: string, on: boolean, label: string, extra?: ReactNode) => (
    <Link
      href={href}
      prefetch={false}
      aria-current={on ? "page" : undefined}
      className={`inline-flex h-11 items-center gap-2 rounded-control px-2 text-xs font-medium transition-colors duration-150 lg:h-9 ${
        on ? "bg-raised text-text" : "text-text-muted hover:text-text"
      }`}
    >
      {label}
      {extra}
    </Link>
  );

  return (
    <header className="glass relative z-30 border-x-0 border-t-0 lg:fixed lg:inset-x-0 lg:top-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 xl:gap-x-6 px-4 py-2 lg:h-14 lg:flex-nowrap lg:py-0">
        <div className="flex shrink-0 items-center gap-2 xl:gap-4">
          <span className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-[28deg]" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="18" cy="18" r="13" />
              <ellipse cx="18" cy="18" rx="6" ry="13" />
              <ellipse cx="18" cy="18" rx="17" ry="5" />
              <circle cx="18" cy="18" r="2" fill="currentColor" />
            </svg>
            <span className={current === "ask" ? "lg:max-xl:sr-only" : undefined}>
              {t("nav.product")}
            </span>
          </span>
          <nav className="flex items-center gap-1" aria-label={t("nav.label")}>
            {navItem("/", current === "ask", t("nav.ask"))}
            {navItem(
              "/edit",
              current === "edit",
              t("nav.edit"),
              pendingCount > 0 ? (
                <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-text px-1.5 text-xs text-text-on-light">
                  {pendingCount}
                </span>
              ) : null,
            )}
          </nav>
        </div>

        <div className="ml-auto flex items-center gap-4 lg:order-last">
          <span
            className="contents"
            onClickCapture={(event) => {
              if (!event.altKey) return;
              event.preventDefault();
              event.stopPropagation();
              setShowModel((shown) => !shown);
            }}
          >
            <Switch checked={aiOn} onChange={onAi} label={t("nav.aiSwitch")} />
          </span>
          {showModel && <ModelProviderControl t={t} />}
          <SegmentedControl
            label={t("nav.language")}
            value={lang}
            onChange={onLang}
            options={[
              { value: "ro", label: t("nav.langRo") },
              { value: "en", label: t("nav.langEn") },
            ]}
          />
        </div>

        {center && <div className="order-last flex w-full min-w-0 flex-wrap items-center gap-2 lg:order-none lg:flex-nowrap lg:w-auto lg:flex-1 lg:justify-center">{center}</div>}
      </div>
    </header>
  );
}
