"use client";

import { ArrowUp, History, CornerDownLeft } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";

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
  autoFocus,
  docked,
  controls,
  status,
}: {
  t: Translate;
  busy: boolean;
  examples: string[];
  recent: string[];
  onSubmit: (text: string) => void;
  autoFocus: boolean;
  docked: boolean;
  controls?: ReactNode;
  status?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);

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

  const questions = (examples.length > 0 || recent.length > 0) && (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out lg:content-end ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="flex min-h-0 flex-col overflow-clip lg:justify-end">
        <div className={`grid shrink-0 gap-4 pt-3 lg:pt-0 lg:pb-3 ${examples.length > 0 && recent.length > 0 ? "md:grid-cols-2" : ""}`}>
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
                        className="flex min-h-9 w-full items-center gap-2 rounded-control px-2 text-left text-xs text-text-muted hover:bg-raised hover:text-text"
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
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open || e.nativeEvent.isComposing) return;
        e.stopPropagation();
        if (e.target instanceof HTMLElement) e.target.blur();
      }}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      {docked && questions}
      <div className="flex items-start gap-2 rounded-control bg-raised lg:items-end py-2 pr-2 pl-4 ring-line-strong transition-shadow duration-150 focus-within:ring-1">
        <label htmlFor="composer" className="sr-only">
          {t("ask.composerLabel")}
        </label>
        <textarea
          id="composer"
          ref={ref}
          autoFocus={autoFocus}
          value={text}
          rows={1}
          maxLength={500}
          placeholder={t("ask.placeholder")}
          onFocus={() => setOpen(true)}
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
          className="scrollbar-quiet box-content max-h-[3lh] min-h-[1lh] min-w-0 flex-1 field-sizing-content resize-none bg-transparent py-2.5 text-md text-text outline-none placeholder-shown:overflow-hidden placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap placeholder:text-text-subtle lg:py-1.5"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy}
          aria-label={t("ask.submit")}
          className="grid size-11 shrink-0 place-items-center rounded-control bg-text text-text-on-light transition-opacity duration-150 hover:bg-text-muted disabled:opacity-70 lg:size-9"
        >
          <ArrowUp aria-hidden className="size-4" strokeWidth={2.25} />
        </button>
      </div>
      {status}
      {controls && <div className="mt-3">{controls}</div>}
      {!docked && questions}
    </div>
  );
}
