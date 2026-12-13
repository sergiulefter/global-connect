"use client";

import { CornerDownLeft } from "lucide-react";
import { useRef, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import { ProgressLine } from "./ProgressLine";
import { SendIcon } from "./SendIcon";

export const EDIT_BOX_MAX = 4000;

/**
 * The Edit Box (screens/edit.md): three lines of `md` text, typed or
 * pasted, up to 4000 characters. The button or Ctrl/Cmd+Enter submits;
 * empty text does nothing. The text belongs to the screen, which keeps it
 * on an error and clears it when Proposals arrive.
 */
export function EditBox({
  t,
  text,
  onText,
  onSubmit,
  busy,
  examples,
  status,
}: {
  t: Translate;
  text: string;
  onText: (text: string) => void;
  onSubmit: (text: string) => void;
  busy: boolean;
  examples: string[];
  status?: ReactNode;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    const value = text.trim();
    if (value && !busy) onSubmit(value);
  };

  return (
    <div>
      <div className="glass rounded-panel p-2 transition-shadow duration-150 focus-within:ring-1 focus-within:ring-line-strong">
        <label htmlFor="edit-box" className="sr-only">
          {t("edit.boxLabel")}
        </label>
        <textarea
          id="edit-box"
          ref={ref}
          value={text}
          rows={3}
          maxLength={EDIT_BOX_MAX}
          placeholder={t("edit.placeholder")}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
          className="scrollbar-quiet block max-h-[12lh] min-h-[3lh] w-full field-sizing-content resize-none bg-transparent px-3 pt-2 text-md text-text outline-none placeholder:text-text-subtle"
        />
        <div className="flex items-center justify-end gap-3 pt-2">
          {text.length > EDIT_BOX_MAX * 0.9 && (
            <span className="tabular text-xs text-text-subtle">
              {t("edit.count", { n: text.length, max: EDIT_BOX_MAX })}
            </span>
          )}
          <span className="hidden text-xs text-text-subtle md:inline">
            {t("edit.shortcut")}
          </span>
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim() || busy}
            aria-busy={busy}
            className="focus-ring inline-flex h-11 items-center gap-1 rounded-control bg-text pr-3 pl-4 text-base font-medium text-text-on-light transition-[background-color,opacity] duration-150 enabled:hover:bg-text-muted disabled:cursor-default disabled:opacity-40 aria-busy:opacity-100 lg:h-9 lg:text-xs"
          >
            {t("edit.submit")}
            <SendIcon busy={busy} />
          </button>
        </div>
      </div>

      <ProgressLine busy={busy} label={t("edit.progress")} className="px-2 pt-3" />
      {status}

      {examples.length > 0 && (
        <div className="mt-3">
          <p className="px-2 pb-1 text-xs text-text-subtle">
            {t("edit.examples")}
          </p>
          <ul>
            {examples.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  onClick={() => {
                    onText(example);
                    ref.current?.focus();
                  }}
                  className="focus-ring flex min-h-9 w-full items-center gap-2 rounded-control px-2 text-left text-xs text-text-muted transition-colors duration-150 hover:bg-raised hover:text-text"
                >
                  <CornerDownLeft
                    aria-hidden
                    className="size-3.5 shrink-0 text-text-subtle"
                  />
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
