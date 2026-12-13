"use client";

import { Menu, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Lang } from "@/i18n/messages";
import type { Translate } from "@/app/providers";
import { ModelProviderControl } from "./ModelProviderControl";
import { SegmentedControl } from "./SegmentedControl";
import { Switch } from "./Switch";

export function Header({
  t,
  lang,
  onLang,
  aiOn,
  onAi,
  pendingCount,
  current,
  center,
  compact = false,
}: {
  t: Translate;
  lang: Lang;
  onLang: (lang: Lang) => void;
  aiOn: boolean;
  onAi: (on: boolean) => void;
  pendingCount: number;
  current: "ask" | "edit";
  center?: ReactNode;
  compact?: boolean;
}) {
  // Alt + click on the AI Switch shows the choice of model provider, for the team, not for the demo.
  const [showModel, setShowModel] = useState(false);

  const [open, setOpen] = useState<"search" | "navigation" | null>(null);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const navigation = open === "navigation";
  const search = compact && open === "search";
  // A new Query puts its controls inline. Returning to Explore starts collapsed.
  if (!compact && open === "search") setOpen(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || header.current?.contains(target)) return;
      // The Filters panel returns focus to the button inside the search controls.
      if (target.closest('[role="dialog"]')) return;
      setOpen(null);
    };
    const desktop = window.matchMedia("(min-width: 768px)");
    const close = () => setOpen(null);
    desktop.addEventListener("change", close);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  const navItem = (href: string, on: boolean, label: string, extra?: ReactNode) => (
    <Link
      href={href}
      prefetch={false}
      aria-current={on ? "page" : undefined}
      onClick={() => setOpen(null)}
      className={`inline-flex h-11 items-center gap-2 rounded-control px-2 text-xs font-medium transition-colors duration-150 max-md:flex-1 max-md:justify-center lg:h-9 ${
        on ? "bg-raised text-text" : "text-text-muted hover:text-text"
      }`}
    >
      {label}
      {extra}
    </Link>
  );

  return (
    <header
      ref={header}
      className="glass relative z-30 border-x-0 border-t-0 lg:fixed lg:inset-x-0 lg:top-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(null);
        (navigation ? menuButton : searchButton).current?.focus();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 md:gap-3 lg:h-14 lg:flex-nowrap lg:py-0 xl:gap-6">
        <Link
          href="/"
          prefetch={false}
          className="flex h-11 shrink-0 items-center gap-2 rounded-control text-base font-semibold tracking-tight"
        >
          <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-[28deg]" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="18" cy="18" r="13" />
            <ellipse cx="18" cy="18" rx="6" ry="13" />
            <ellipse cx="18" cy="18" rx="17" ry="5" />
            <circle cx="18" cy="18" r="2" fill="currentColor" />
          </svg>
          <span className={current === "ask" ? "lg:max-xl:sr-only" : undefined}>{t("nav.product")}</span>
        </Link>

        <div className="-mr-2 ml-auto flex items-center gap-1 md:hidden">
          {compact && (
            <button
              ref={searchButton}
              type="button"
              disabled={!center}
              aria-expanded={search}
              aria-controls={`${id}-search`}
              onClick={() => setOpen(search ? null : "search")}
              className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-xs font-medium text-text-muted hover:text-text aria-expanded:bg-raised aria-expanded:text-text disabled:opacity-50"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              <span className="max-[350px]:sr-only">{t("nav.search")}</span>
            </button>
          )}
          <button
            ref={menuButton}
            type="button"
            aria-label={t("nav.label")}
            aria-expanded={navigation}
            aria-controls={`${id}-navigation`}
            onClick={() => setOpen(navigation ? null : "navigation")}
            className="relative grid size-11 place-items-center rounded-control hover:bg-raised aria-expanded:bg-raised"
          >
            {navigation ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
            {!navigation && pendingCount > 0 && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-text" />}
          </button>
        </div>

        <div
          id={`${id}-navigation`}
          className={`${navigation ? "grid" : "hidden"} absolute top-full right-4 z-20 w-64 max-w-[calc(100%-2rem)] gap-3 rounded-panel border border-line bg-panel p-3 shadow-float md:contents`}
        >
          <nav className="flex items-center gap-1" aria-label={t("nav.label")}>
            {navItem("/app", current === "ask", t("nav.ask"))}
            {navItem(
              "/app/edit",
              current === "edit",
              t("nav.edit"),
              pendingCount > 0 ? (
                <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-text px-1.5 text-xs text-text-on-light">
                  {pendingCount}
                </span>
              ) : null,
            )}
          </nav>
          <div className="flex items-center justify-between gap-4 max-md:flex-wrap max-md:border-t max-md:border-line max-md:pt-3 md:ml-auto lg:order-last">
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
        </div>

        {center && (
          <div
            id={`${id}-search`}
            className={`order-last flex w-full min-w-0 flex-wrap items-center gap-2 lg:order-none lg:w-auto lg:flex-1 lg:flex-nowrap lg:justify-center ${
              compact ? search
                ? "max-md:absolute max-md:inset-x-0 max-md:top-full max-md:border-b max-md:border-line max-md:bg-panel max-md:p-4 max-md:shadow-float"
                : "max-md:hidden"
              : ""
            }`}
          >
            {center}
          </div>
        )}
      </div>
    </header>
  );
}
