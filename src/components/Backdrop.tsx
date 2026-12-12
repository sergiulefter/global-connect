"use client";

import { MeshGradient } from "@paper-design/shaders-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { divisionValue, themeValue } from "./division";

/*
  Moving mesh background (design-system.md, "Effects"). Its colour is the
  Division of the active Opportunity, changing over 700 ms; neutral graphite
  when there is none. Starting values from the design system.
*/
const MIX = [0.01, 0.22, 0.08, 0.03];
const meshPixels = [320_000, 60_000, 12_000];

function parse(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);

function palette(stage: string, accent: string | null): number[][] {
  const s = parse(stage);
  const a = accent ? parse(accent) : mix(s, parse(themeValue("--color-text-subtle")), 0.35);
  return MIX.map((k) => mix(s, a, k));
}

export function Backdrop({ divisionIndex, globe }: { divisionIndex: number | null; globe?: boolean }) {
  const reduce = useReducedMotion();
  const [colors, setColors] = useState<string[] | null>(null);
  const current = useRef<number[][] | null>(null);
  const [level, setLevel] = useState(0);

  // Sample the first few seconds with the Globe. Leave fast devices alone,
  // and reduce shader work on slower ones without skipping animation frames.
  useEffect(() => {
    if (!globe || reduce || level === meshPixels.length - 1) return;
    let last = 0, frames = 0, missed = 0;
    const sample = (now: number) => {
      const gap = now - last;
      last = now;
      if (gap > 20 && gap < 100) missed++;
      if (++frames % 24 === 0) {
        if (missed >= 4) {
          setLevel(level + 1);
          return;
        }
        missed = 0;
      }
      if (frames < 120) raf = requestAnimationFrame(sample);
    };
    let raf = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(raf);
  }, [globe, reduce, level]);

  useEffect(() => {
    const stage = themeValue("--color-stage");
    if (!stage) return;
    const target = palette(stage, divisionIndex === null ? null : divisionValue(divisionIndex));
    const from = current.current ?? target;
    if (reduce || from === target) {
      current.current = target;
      const id = requestAnimationFrame(() => setColors(target.map(toHex)));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      const frame = from.map((c, i) => mix(c, target[i], e));
      current.current = frame;
      setColors(frame.map(toHex));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [divisionIndex, reduce]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-stage">
      {colors && (
        <MeshGradient
          className="absolute inset-0 size-full"
          colors={colors}
          maxPixelCount={globe ? meshPixels[level] : undefined}
          distortion={0.85}
          swirl={0.35}
          grainOverlay={0.12}
          offsetX={0.25}
          scale={1.1}
          speed={reduce ? 0 : 0.18}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 62% 50%, transparent 0%, color-mix(in srgb, var(--color-stage) 55%, transparent) 70%, color-mix(in srgb, var(--color-stage) 90%, transparent) 100%)",
        }}
      />
    </div>
  );
}
