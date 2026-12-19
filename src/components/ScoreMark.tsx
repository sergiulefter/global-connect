"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** The score with a thin meter below, filled to the score. Counts up when `count` is set. */
export function ScoreMark({ score, size = "md", count = false }: { score: number; size?: "base" | "md" | "2xl"; count?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!count || reduce) {
      el.textContent = String(score);
      return;
    }
    const controls = animate(0, score, {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = String(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [score, count, reduce]);

  const textSize = size === "2xl" ? "text-2xl" : size === "base" ? "text-base" : "text-md";
  const barWidth = size === "2xl" ? "w-16" : size === "base" ? "w-8" : "w-10";

  return (
    <div className={`flex flex-col items-end ${size === "2xl" ? "gap-2" : "gap-1"}`}>
      <span
        ref={ref}
        className={`tabular font-semibold ${textSize}`}
      >
        {score}
      </span>
      <span className={`block h-0.5 overflow-hidden rounded-full bg-meter-track ${barWidth}`}>
        <span className="block h-full bg-meter-fill" style={{ width: `${score}%` }} />
      </span>
    </div>
  );
}
