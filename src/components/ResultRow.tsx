"use client";

import { PanelRightOpen } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { ScoreMark } from "./ScoreMark";

const SPRING = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 } as const;

export function ResultRow({ children, label, rank, score, active, pinned, actions, onOpen }: {
  children: ReactNode;
  label: string;
  rank?: number;
  score?: number;
  active?: boolean;
  pinned?: boolean;
  actions?: ReactNode;
  onOpen: () => void;
}) {
  return (
    <div className={`group relative border-t border-line ${actions ? "flex h-full flex-col" : ""}`}>
      {active && (
        <motion.span
          layoutId="row-highlight"
          transition={SPRING}
          className={`pointer-events-none absolute inset-0 rounded-panel bg-mark ${pinned ? "ring-1 ring-line-strong ring-inset" : ""}`}
        />
      )}
      <div className="relative flex-1">
        <div className={`pointer-events-none relative grid gap-3 px-3 pt-3 ${rank
          ? "grid-cols-[1.5rem_1fr_auto]"
          : "grid-cols-[minmax(0,1fr)] rounded-panel pr-9"} ${actions ? "pb-1" : "pb-3 group-hover:bg-mark group-focus-within:bg-mark"}`}>
          {rank && <span className="tabular pt-0.5 text-xs text-text-subtle">{String(rank).padStart(2, "0")}</span>}
          <div className="min-w-0">{children}</div>
          {score !== undefined && <ScoreMark score={score} />}
        </div>
        <button
          type="button"
          onClick={onOpen}
          aria-label={label}
          className="absolute inset-0 rounded-panel text-text-subtle hover:text-text focus-visible:text-text"
        >
          <span className={`absolute grid place-items-center ${rank ? "right-2 bottom-2 size-11 lg:size-9" : "right-0 top-1/2 size-9 -translate-y-1/2 [@media(hover:none)]:opacity-100"} ${
            active || pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          }`}>
            <PanelRightOpen aria-hidden className="size-4" />
          </span>
        </button>
      </div>
      {actions && <div className="relative">{actions}</div>}
    </div>
  );
}
