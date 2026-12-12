"use client";

import { motion } from "motion/react";
import { useId } from "react";

const SPRING = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 } as const;

/** Mutually exclusive options with a sliding highlight. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex shrink-0 rounded-control bg-raised p-0.5 ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`relative min-h-11 rounded-control px-3 text-xs whitespace-nowrap transition-colors duration-150 lg:min-h-8 ${
              on ? "text-text" : "text-text-muted hover:text-text disabled:cursor-default disabled:text-text-subtle disabled:opacity-60 disabled:hover:text-text-subtle"
            }`}
          >
            {on && <motion.span layoutId={`seg-${id}`} transition={SPRING} className="absolute inset-0 rounded-control bg-stage" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
