"use client";

import { ChevronDown, RotateCw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { getAnchorDetails } from "@/app/api-client";
import type { Translate } from "@/app/providers";
import { formatDate, formatReach } from "@/i18n/format";
import type { Names } from "@/i18n/sentences";
import { isCompilation } from "@/shared/appearance";
import type { ProjectPage, TalentPage } from "@/shared/pages";
import { Skeleton } from "./Skeleton";

type Props = {
  type: "talent" | "project";
  id: string;
  name: string;
  names: Names;
  t: Translate;
  desktop: boolean;
  showName: boolean;
};

function summary(details: TalentPage | ProjectPage, names: Names, t: Translate) {
  if ("bio" in details) {
    return [
      names.enumLabel("talentType", details.type),
      details.division.name,
      details.reach !== null && t("card.reach", { reach: formatReach(details.reach, names.lang) }),
    ].filter(Boolean).join(" · ");
  }
  const dates = [details.startDate];
  if (details.endDate && details.endDate !== details.startDate) dates.push(details.endDate);
  return [
    isCompilation(details) ? t("history.compilation") : names.enumLabel("projectType", details.type),
    names.enumLabel("projectStatus", details.status),
    dates.map((date) => formatDate(date, names.lang)).join(" – "),
  ].join(" · ");
}

function useDetails(type: Props["type"], id: string, t: Translate) {
  const [details, setDetails] = useState<TalentPage | ProjectPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Let an immediately superseded mount finish cleanup before starting a Store read.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const page = await getAnchorDetails(type, id, signal);
        if (!signal.aborted) setDetails(page);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    });
    return () => controller.abort();
  }, [type, id, attempt]);

  const pending = failed ? (
    <button type="button" className="flex min-h-11 items-center gap-2 text-left text-text-muted hover:text-text"
      onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
      <RotateCw aria-hidden className="size-4 shrink-0" />
      {t("ask.retryAnchor")}
    </button>
  ) : (
    <div className="flex h-11 flex-col justify-center gap-2">
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
  return { details, pending };
}

function Description({ details, names, t }: Pick<Props, "names" | "t"> & { details: TalentPage | ProjectPage }) {
  const text = ("bio" in details ? details.bio : details.description)?.trim();
  return (
    <>
      {text && <p className="text-base">{text}</p>}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line pt-3 empty:hidden">
        {details.genres.length > 0 && (
          <>
            <dt className="text-text-subtle">{t("ask.groupGenre")}</dt>
            <dd>{names.list(details.genres.map((genre) => names.lang === "ro" ? genre.nameRo : genre.nameEn))}</dd>
          </>
        )}
        {details.platforms.length > 0 && (
          <>
            <dt className="text-text-subtle">{t("ask.anchorPlatforms")}</dt>
            <dd>{names.list(details.platforms.map((platform) => names.enumLabel("platform", platform)))}</dd>
          </>
        )}
      </dl>
      <p className="mt-3 text-text-subtle">{t("ask.anchorUpdated", { date: formatDate(details.updatedAt, names.lang) })}</p>
    </>
  );
}

export function TalentSummary({ id, names, t }: Pick<Props, "id" | "names" | "t">) {
  const { details, pending } = useDetails("talent", id, t);
  if (!details) return pending;
  return (
    <div className="text-xs wrap-anywhere">
      <p className="mb-4 text-text-muted">{summary(details, names, t)}</p>
      <Description details={details} names={names} t={t} />
    </div>
  );
}

// The parent keys the preview by Anchor and Data Version, independently of filter changes.
export function AnchorPreview({ type, id, name, names, t, desktop, showName }: Props) {
  const { details, pending } = useDetails(type, id, t);
  const [mode, setMode] = useState<"closed" | "hover" | "pinned">("closed");
  const open = mode !== "closed";
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setMode("closed");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      setMode("closed");
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const layout = "relative mt-2 min-w-0 text-left text-xs lg:mt-0 lg:max-w-80 lg:border-l lg:border-line-strong lg:pl-2 xl:pl-3";
  if (!details) return <div className={layout}>{pending}</div>;

  const about = t("ask.aboutAnchor", { name });
  return (
    <div ref={root} className={layout}
      onPointerEnter={(event) => {
        if (desktop && event.pointerType === "mouse" && !event.buttons && !open) setMode("hover");
      }}
      onPointerLeave={() => setMode((current) => current === "hover" ? "closed" : current)}
    >
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={panelId} aria-label={about}
        aria-describedby={`${panelId}-summary`}
        onClick={() => setMode(mode === "pinned" ? "closed" : "pinned")}
        className="flex min-h-11 w-full items-center gap-2 rounded-control text-left text-text-muted transition-colors duration-(--duration-fast) hover:text-text lg:w-fit"
      >
        <span id={`${panelId}-summary`} className="min-w-0 flex-1 wrap-anywhere">
          {summary(details, names, t)}
        </span>
        <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform duration-(--duration-fast) ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={panelId} role="region" aria-label={about} inert={!open}
        className={`lg:absolute lg:top-full lg:right-0 lg:w-96 lg:pt-4 ${open ? "opacity-100" : "hidden opacity-0 lg:invisible lg:block"} transition-[opacity,visibility] duration-(--duration-fast) ease-out`}>
        <div className="scrollbar-quiet relative border-b border-line pb-4 wrap-anywhere lg:glass-strong lg:max-h-[60dvh] lg:overflow-y-auto lg:overscroll-contain lg:rounded-panel lg:p-4">
          {showName && <h3 className="mb-2 text-md font-semibold lg:pr-10">{name}</h3>}
          {desktop && (
            <button type="button" aria-label={t("card.close")}
              className="absolute top-1 right-1 grid size-11 place-items-center rounded-control text-text-muted hover:text-text"
              onClick={() => { setMode("closed"); trigger.current?.focus(); }}>
              <X aria-hidden className="size-4" />
            </button>
          )}
          <Description details={details} names={names} t={t} />
        </div>
      </div>
    </div>
  );
}
