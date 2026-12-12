"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId, useRef, type ReactNode } from "react";

const SPRING = {
  type: "spring",
  stiffness: 260,
  damping: 32,
  mass: 0.9,
} as const;

/**
 * Underline tabs (design-system.md). The underline slides to the active tab,
 * like the highlight of a segmented control. Arrow keys move between tabs.
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  idPrefix,
}: {
  tabs: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** Tab `i` controls the panel with id `${idPrefix}-panel-${value}`. */
  idPrefix: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (from: number, step: number) => {
    const next = (from + step + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-6 border-b border-line"
    >
      {tabs.map((tab, i) => {
        const on = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.value}`}
            aria-selected={on}
            aria-controls={`${idPrefix}-panel-${tab.value}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(i, 1);
              else if (e.key === "ArrowLeft") move(i, -1);
              else return;
              e.preventDefault();
            }}
            className={`focus-ring relative -mb-px flex h-11 items-center gap-2 text-base font-medium transition-colors duration-150 ${
              on ? "text-text" : "text-text-muted hover:text-text"
            }`}
          >
            {tab.label}
            {on && (
              <motion.span
                layoutId={`tab-${id}`}
                transition={reduce ? { duration: 0 } : SPRING}
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-text"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
