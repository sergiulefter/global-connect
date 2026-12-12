"use client";

import { ArrowUp, History, CornerDownLeft } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { animateComposerGlobe } from "./composer-globe";

/**
 * The Composer grows with the draft. Questions open away from the controls
 * so the field and the submit button stay in place.
 * Enter submits, Shift+Enter adds a line. After submit it closes and keeps the text.
 */
export function Composer({
  t,
  busy,
  examples,
  recent,
  onSubmit,
  placement,
  onActivate,
  controls,
  status,
}: {
  t: Translate;
  busy: boolean;
  examples: string[];
  recent: string[];
  onSubmit: (text: string) => void;
  placement: "explore" | "bottom" | "inline";
  onActivate?: () => void;
  controls?: ReactNode;
  status?: ReactNode;
}) {
  const explore = placement === "explore";
  const docked = placement === "bottom";
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const globe = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (busy && globe.current) return animateComposerGlobe(globe.current);
  }, [busy]);

  const submit = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSubmit(value);
    setOpen(false);
    ref.current?.blur();
  };
  const fill = (value: string) => {
    setText(value);
    ref.current?.focus();
  };

  const progress = (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out ${
        busy ? "grid-rows-[1fr] opacity-100 motion-safe:delay-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="min-h-0 overflow-clip" aria-hidden="true">
        <div className={`flex items-center gap-3 text-xs font-medium text-text-muted ${explore ? "rounded-panel bg-glass px-4 py-3" : "px-2 pt-2 lg:pt-1 lg:pb-3"}`}>
          <span>{t("ask.progress")}</span>
          <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-meter-track">
            <span className="composer-sweep block h-full w-1/2" />
          </span>
        </div>
      </div>
    </div>
  );

  const questions = (examples.length > 0 || recent.length > 0) && (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out lg:content-end ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className={explore ? "min-h-0 overflow-clip" : "flex min-h-0 flex-col overflow-clip lg:justify-end"}>
        <div className={`grid shrink-0 gap-4 ${explore ? "explore-questions glass-strong scrollbar-quiet overflow-y-auto rounded-panel p-3" : "pt-3 lg:pt-0 lg:pb-3"} ${examples.length > 0 && recent.length > 0 ? "md:grid-cols-2" : ""}`}>
          {[
            { title: t("ask.examples"), items: examples, icon: CornerDownLeft },
            { title: t("ask.recent"), items: recent, icon: History },
          ]
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <div key={g.title} className="min-w-0">
                <p className="px-2 pb-1 text-xs text-text-subtle">{g.title}</p>
                <ul>
                  {g.items.map((q) => (
                    <li key={q}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => fill(q)}
                        className={`flex w-full items-center gap-2 rounded-control px-2 text-left text-xs text-text-muted hover:bg-raised hover:text-text ${explore ? "min-h-11" : "min-h-9"}`}
                      >
                        <g.icon aria-hidden className="size-3.5 shrink-0 text-text-subtle" />
                        <span className="truncate">{q}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={root}
      className={explore ? "flex flex-col" : undefined}
      data-busy={busy}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open || e.nativeEvent.isComposing) return;
        e.stopPropagation();
        if (e.target instanceof HTMLElement) e.target.blur();
      }}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <span className="sr-only" role="status" aria-atomic="true">{busy ? t("ask.progress") : null}</span>
      {docked && questions}
      {docked && progress}
      <div className={explore
        ? "explore-field flex items-end gap-3 p-3 pl-4 md:pl-6"
        : "flex items-start gap-2 rounded-control bg-raised py-2 pr-2 pl-4 ring-line-strong transition-shadow duration-150 focus-within:ring-1 lg:items-end"
      }>
        <label htmlFor="composer" className="sr-only">
          {t("ask.composerLabel")}
        </label>
        <textarea
          id="composer"
          ref={ref}
          value={text}
          rows={1}
          maxLength={500}
          placeholder={t(explore ? "ask.homePlaceholder" : docked ? "ask.refinePlaceholder" : "ask.refinePlaceholderShort")}
          onFocus={() => {
            onActivate?.();
            setOpen(true);
          }}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          className={`scrollbar-quiet box-content max-h-[3lh] min-h-[1lh] min-w-0 flex-1 field-sizing-content resize-none bg-transparent py-2.5 text-md text-text outline-none placeholder-shown:overflow-hidden placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap ${explore ? "placeholder:text-text-muted" : "placeholder:text-text-subtle lg:py-1.5"}`}
        />
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy}
          aria-busy={busy}
          aria-label={t("ask.submit")}
          className={`grid size-11 shrink-0 place-items-center bg-text text-text-on-light transition-opacity duration-150 enabled:hover:bg-text-muted disabled:cursor-default ${explore ? "rounded-full" : "rounded-control disabled:opacity-70 lg:size-9"}`}
        >
          <ArrowUp aria-hidden strokeWidth={2.25}
            className={`col-start-1 row-start-1 ${explore ? "size-5" : "size-4"} transition-[opacity,scale] duration-(--duration-base) ease-out ${busy ? "scale-75 opacity-0" : ""}`} />
          <canvas ref={globe} aria-hidden="true" width={72} height={72}
            className={`col-start-1 row-start-1 size-6 transition-[opacity,scale] duration-(--duration-base) ease-out ${busy ? "" : "scale-75 opacity-0"}`} />
        </button>
      </div>
      {status}
      {controls && <div className="mt-3">{controls}</div>}
      {explore && (
        <div className={`order-first transition-[padding] duration-(--duration-base) ${open || busy ? "pb-2" : ""}`}>
          {progress}
          {questions}
        </div>
      )}
      {placement === "inline" && progress}
      {placement === "inline" && questions}
    </div>
  );
}
