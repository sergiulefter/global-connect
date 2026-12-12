"use client";

import { ArrowUp, History, CornerDownLeft } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";

/**
 * The Composer (screens/ask.md): a plain field that grows. Open on focus or
 * typing: three lines, with example questions and the last three questions.
 * Enter submits, Shift+Enter adds a line. After submit it closes and keeps the text.
 */
export function Composer({
  t,
  busy,
  examples,
  recent,
  onSubmit,
  autoFocus,
  status,
  hero = false,
}: {
  t: Translate;
  busy: boolean;
  examples: string[];
  recent: string[];
  onSubmit: (text: string) => void;
  autoFocus: boolean;
  status?: ReactNode;
  /** In the middle of the stage before the first answer: suggestions stay open, below the field. */
  hero?: boolean;
}) {
  const [text, setText] = useState("");
  const [focusOpen, setOpen] = useState(false);
  const open = hero || focusOpen;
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

  const suggestions = (
      <AnimatePresence initial={false}>
      {open && (examples.length > 0 || recent.length > 0) && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className={`grid gap-4 pb-3 ${examples.length > 0 && recent.length > 0 ? "md:grid-cols-2" : ""}`}>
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
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div
      ref={root}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      {!hero && suggestions}
      <div className="flex items-end gap-2 rounded-control bg-raised py-2 pr-2 pl-4 ring-line-strong transition-shadow duration-150 focus-within:ring-1">
        <label htmlFor="composer" className="sr-only">
          {t("ask.composerLabel")}
        </label>
        <textarea
          id="composer"
          ref={ref}
          autoFocus={autoFocus}
          value={text}
          rows={open ? 3 : 1}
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
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className={`min-h-7 flex-1 resize-none bg-transparent py-0.5 text-md text-text outline-none placeholder:text-text-subtle ${open ? "" : "overflow-hidden text-ellipsis whitespace-nowrap"}`} 
        />
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy}
          aria-label={t("ask.submit")}
          className="grid size-11 shrink-0 place-items-center rounded-control bg-text text-text-on-light transition-opacity duration-150 hover:bg-text-muted disabled:opacity-30 lg:size-9"
        >
          <ArrowUp aria-hidden className="size-4" strokeWidth={2.25} />
        </button>
      </div>
      {status}
      {hero && <div className="mt-3">{suggestions}</div>}
    </div>
  );
}
