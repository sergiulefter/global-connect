"use client";

import { X } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";

/** A Filter that has a value: label, value and a remove button. */
export function FilterChip({
  label,
  value,
  onRemove,
  removeLabel,
}: {
  label: string;
  value: string;
  onRemove?: () => void;
  removeLabel: string;
}) {
  return (
    <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-raised pr-1 pl-3 text-xs whitespace-nowrap lg:min-h-7">
      {/* "Energie scăzută" already says "Energie". */}
      {!value.toLowerCase().startsWith(label.toLowerCase()) && <span className="text-text-subtle">{label}</span>}
      <span className="font-medium text-text">{value}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="ml-0.5 grid size-9 shrink-0 place-items-center rounded-full text-text-subtle hover:bg-line-strong hover:text-text lg:size-5"
        >
          <X aria-hidden className="size-3.5" strokeWidth={2} />
        </button>
      ) : (
        <span className="w-2" />
      )}
    </span>
  );
}

export interface ChipItem {
  key: string;
  label: string;
  chip: ReactNode;
}

const GAP = 6;
const MAX_VISIBLE = 2;

/**
 * The Filter Chips on one row that never wraps. Shows at most 2 chips for
 * fields not stated in the answer sentence; any remaining chips fold into
 * "Applied filters (n)" which opens the Filters panel. `end` ("Clear all")
 * stays after the row.
 */
export function FilterChipRow({ items, totalCount, end, onMore, t }: { items: ChipItem[]; totalCount?: number; end?: ReactNode; onMore: () => void; t: Translate }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(Math.min(items.length, MAX_VISIBLE));

  useLayoutEffect(() => {
    const row = rowRef.current;
    const mirror = mirrorRef.current;
    if (!row || !mirror) return;
    const fit = () => {
      const kids = Array.from(mirror.children) as HTMLElement[];
      const widths = kids.slice(0, -1).map((k) => k.offsetWidth);
      const moreW = kids[kids.length - 1]?.offsetWidth ?? 0;
      const room = row.clientWidth;
      const max = Math.min(widths.length, MAX_VISIBLE);
      let used = 0;
      let k = 0;
      for (; k < max; k++) {
        const next = used + (k > 0 ? GAP : 0) + widths[k];
        const rest = k + 1 < widths.length ? GAP + moreW : 0;
        if (next + rest > room) break;
        used = next;
      }
      setShown(k);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(row);
    ro.observe(mirror);
    return () => ro.disconnect();
  }, [items, totalCount]);

  const folded = items.slice(shown);
  const badgeCount = totalCount ?? items.length;
  return (
    <div className="relative flex items-center gap-2">
      <div ref={rowRef} className="flex min-w-0 flex-1 items-center overflow-hidden" style={{ gap: GAP }}>
        {items.slice(0, shown).map((it) => (
          <Fragment key={it.key}>{it.chip}</Fragment>
        ))}
        {folded.length > 0 && (
          <button
            type="button"
            onClick={onMore}
            title={t("results.moreChipsLabel", { n: folded.length, labels: folded.map((f) => f.label).join(", ") })}
            aria-label={t("results.moreChipsLabel", { n: folded.length, labels: folded.map((f) => f.label).join(", ") })}
            className="tabular min-h-11 shrink-0 rounded-full bg-raised px-3 text-xs font-medium text-text hover:bg-line-strong lg:min-h-7"
          >
            {t("answer.filters", { n: badgeCount })}
          </button>
        )}
      </div>
      {end}
      {/* Measures every chip at its natural width, out of sight; the zero-size box keeps it from widening the panel. */}
      <div aria-hidden className="pointer-events-none invisible absolute top-0 left-0 size-0 overflow-hidden">
        <div ref={mirrorRef} inert className="flex w-max">
          {items.map((it) => (
            <div key={it.key} className="flex shrink-0">
              {it.chip}
            </div>
          ))}
          <span className="tabular min-h-11 shrink-0 rounded-full px-3 text-xs font-medium lg:min-h-7">
            {t("answer.filters", { n: Math.max(badgeCount, 9) })}
          </span>
        </div>
      </div>
    </div>
  );
}
