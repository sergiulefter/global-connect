"use client";

import { ArrowUpLeft, History, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { ProgressLine } from "./ProgressLine";
import type { SearchProgress } from "./search-progress";
import { SendIcon } from "./SendIcon";

export function Composer({ t, busy, stop, progressKind, recent, onSubmit, active, replying, status, context, text, change }: {
  t: Translate;
  busy: boolean;
  stop?: () => void;
  progressKind: SearchProgress | null;
  recent: string[];
  onSubmit: (text: string) => void;
  active: boolean;
  replying?: boolean;
  context?: ReactNode;
  status?: ReactNode;
  text: string;
  change: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    if (!text.trim() || busy) return;
    setOpen(false);
    onSubmit(text.trim());
    ref.current?.blur();
  };

  return (
    <div className="relative" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }} onKeyDown={(e) => {
      if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
      e.stopPropagation();
      if (open) { setOpen(false); ref.current?.focus(); }
      else if (stop) stop();
      else ref.current?.blur();
    }}>
      {open && (
        <div className="glass-strong scrollbar-quiet absolute inset-x-0 bottom-full z-30 mb-2 max-h-[34dvh] overflow-y-auto rounded-panel p-2">
          <p className="px-2 py-1 text-xs text-text-subtle">{t("ask.recent")}</p>
          {recent.map((q) => <button key={q} type="button" className="flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-left text-xs hover:bg-raised"
            onClick={() => { change(q); setOpen(false); ref.current?.focus(); }}>
            <ArrowUpLeft className="size-4 shrink-0" aria-hidden /><span className="line-clamp-2 break-all">{q}</span>
          </button>)}
        </div>
      )}
      {status && <div role="status" className="scrollbar-quiet mb-2 max-h-[32dvh] overflow-y-auto">{status}</div>}
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <ProgressLine t={t} local={!!stop || !busy} kind={progressKind} className="px-1 pb-3" />
        </div>
        {stop && <button type="button" className="mb-1 inline-flex min-h-10 items-center gap-1 rounded-control px-2 text-xs hover:bg-raised" onClick={stop}>
          <X className="size-4" aria-hidden />{t("ai.stop")}
        </button>}
      </div>
      <div className="explore-field p-2">
        {context}
        <div className="flex items-end gap-2 pl-2">
          <label htmlFor="composer" className="sr-only">{t("ask.composerLabel")}</label>
          <textarea id="composer" ref={ref} value={text} rows={1} maxLength={500}
            readOnly={busy} placeholder={t(replying ? "chat.reply" : active ? "chat.follow" : "ask.homePlaceholder")}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            className="scrollbar-quiet box-content max-h-[3lh] min-h-[1lh] min-w-0 flex-1 field-sizing-content resize-none bg-transparent py-2.5 text-md outline-none placeholder-shown:overflow-hidden placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap placeholder:text-text-subtle"
          />
          {!busy && !!recent.length && <button type="button" aria-expanded={open} aria-label={t("ask.recent")} title={t("ask.recent")}
            onClick={() => setOpen(!open)} className="grid size-11 shrink-0 place-items-center rounded-full text-text-subtle hover:bg-highlight hover:text-text">
            {open ? <X className="size-4" /> : <History className="size-4" />}
          </button>}
          <button type="button" onClick={submit} disabled={!text.trim() || busy}
            aria-busy={busy} aria-label={t("ask.submit")}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-text text-text-on-light transition-opacity enabled:hover:bg-text-muted disabled:cursor-default disabled:opacity-70">
            <SendIcon busy={busy} large />
          </button>
        </div>
      </div>
    </div>
  );
}
