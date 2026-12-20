"use client";

import { motion, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { ArrowLeft, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Translate } from "@/app/providers";

type Steps = { index: number; total: number; go: (step: -1 | 1) => void };

/** "2 / 10" with the previous and the next result. */
export function DetailSteps({ index, total, go, t }: Steps & { t: Translate }) {
  if (total < 2) return null;
  const button = "grid size-11 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-30 lg:size-8";
  return (
    <div className="flex items-center gap-1">
      <button type="button" disabled={index === 0} onClick={() => go(-1)} aria-label={t("card.prev")} className={button}>
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <span className="tabular min-w-10 text-center text-xs text-text-muted">{t("card.position", { n: index + 1, total })}</span>
      <button type="button" disabled={index === total - 1} onClick={() => go(1)} aria-label={t("card.next")} className={button}>
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/**
 * The detail in the conversation, from 1024 px: over the list beside the
 * Globe, beside the list in the full-screen conversation. One pane for both,
 * moved by the progress between the two layouts.
 */
export function DetailPane({ progress, beside, label, steps, onClose, t, children }: {
  progress: MotionValue<number>; beside: boolean; label: string; steps?: Steps; onClose: () => void; t: Translate; children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);
  // Another result starts from its top.
  useLayoutEffect(() => { scroller.current?.scrollTo(0, 0); }, [label]);
  const x = useTransform(progress, (p) => `calc(${p} * var(--column))`);
  return (
    <motion.aside aria-label={label} style={{ x }} className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[calc(var(--column)-2px)]">
      <motion.div
        ref={scroller}
        className="glow-corner scrollbar-quiet pointer-events-auto h-full overflow-y-auto overscroll-contain border-l border-line bg-panel"
        initial={reduce ? false : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: 16 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="detail-glass sticky top-0 z-20 flex items-center justify-between gap-2 px-6 py-3">
          <button type="button" onClick={onClose}
            className="-ml-2 inline-flex h-11 items-center gap-2 rounded-control px-2 text-xs text-text-muted hover:bg-raised hover:text-text lg:h-9">
            {beside ? <X aria-hidden className="size-4" /> : <ArrowLeft aria-hidden className="size-4" />}
            {t(beside ? "card.close" : "card.backToList")}
          </button>
          {steps && <DetailSteps {...steps} t={t} />}
        </div>
        <div className="px-6 pt-8 pb-6">{children}</div>
      </motion.div>
    </motion.aside>
  );
}
