"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

/*
  The model, drawn only where the AI works on the landing page (Interpret
  and Pitch). Neutral, never in a Division colour: colour means Division.
  `progress` (0 to 1, from the scroll) carries the signal from the inputs to
  the outputs; once a layer is lit, pulses keep travelling along its
  strongest weights on a slow cycle.
*/
const W = 720, H = 380;
const X = [150, 300, 430, 560];
const HIDDEN = 7;
const CYCLE = 2.4;

function spread(count: number, gap: number) {
  const height = (count - 1) * gap;
  return Array.from({ length: count }, (_, i) => H / 2 - height / 2 + i * gap);
}

/** A fixed weight per edge, so the same net is drawn on every visit. */
function weight(layer: number, i: number, j: number) {
  const s = Math.sin(layer * 127.1 + i * 311.7 + j * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

const ease = (u: number) => u * u * (3 - 2 * u);
const clamp01 = (u: number) => Math.max(0, Math.min(1, u));

export function NeuralNet({ inputs, outputs, progress, live, label }: {
  inputs: string[]; outputs: string[]; progress: number;
  /** Ambient pulses run only while the net is on screen. */
  live: boolean;
  label: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!live || reduce) return;
    let raf = 0;
    const tick = (now: number) => {
      setTime(now / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live, reduce]);

  const p = reduce ? 1 : progress;
  const layers = [
    spread(inputs.length, Math.min(48, 300 / Math.max(1, inputs.length - 1))),
    spread(HIDDEN, 44),
    spread(HIDDEN, 44),
    spread(outputs.length, Math.min(64, 280 / Math.max(1, outputs.length - 1))),
  ];
  // The signal front: inputs light first, then each layer of weights in turn.
  const front = p * (layers.length + 0.2) - 0.4;
  const lit = (layer: number) => ease(clamp01(front - layer + 1));
  const edgeFront = (layer: number) => clamp01(front - layer);

  const edges: { x1: number; y1: number; x2: number; y2: number; w: number; layer: number; key: string }[] = [];
  for (let l = 0; l < layers.length - 1; l++) {
    layers[l].forEach((y1, i) => layers[l + 1].forEach((y2, j) => {
      edges.push({ x1: X[l], y1, x2: X[l + 1], y2, w: weight(l, i, j), layer: l, key: `${l}-${i}-${j}` });
    }));
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="size-full overflow-visible" role="img" aria-label={label}>
      <defs>
        <radialGradient id="nn-pulse">
          <stop offset="0" stopColor="var(--color-text)" stopOpacity="1" />
          <stop offset="1" stopColor="var(--color-text)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {edges.map((e) => {
        const on = edgeFront(e.layer);
        const strong = e.w > 0.62;
        return (
          <line key={e.key} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
            stroke="var(--color-text)" strokeWidth={strong ? 1.1 : 0.7}
            strokeOpacity={0.05 + on * (strong ? 0.34 : 0.1) * (0.5 + e.w / 2)} />
        );
      })}
      {edges.filter((e) => e.w > 0.62).map((e) => {
        const on = edgeFront(e.layer);
        if (on <= 0) return null;
        // While the front crosses the layer, the pulse rides on it; after, it cycles.
        const u = on < 1 ? on : reduce ? -1 : (time / CYCLE + e.w * 7) % 1;
        if (u < 0) return null;
        const x = e.x1 + (e.x2 - e.x1) * u, y = e.y1 + (e.y2 - e.y1) * u;
        return <circle key={"p" + e.key} cx={x} cy={y} r={on < 1 ? 7 : 5} fill="url(#nn-pulse)" opacity={on < 1 ? 1 : 0.55} />;
      })}
      {layers.map((ys, l) => ys.map((y, i) => {
        const a = lit(l);
        return (
          <g key={`n${l}-${i}`}>
            <circle cx={X[l]} cy={y} r={l === 0 || l === layers.length - 1 ? 5 : 4}
              fill={a > 0.5 ? "var(--color-text)" : "var(--color-panel)"}
              fillOpacity={0.25 + a * 0.75}
              stroke="var(--color-text)" strokeOpacity={0.25 + a * 0.6} strokeWidth={1.2} />
            {a > 0 && <circle cx={X[l]} cy={y} r={11} fill="url(#nn-pulse)" opacity={a * 0.22} />}
          </g>
        );
      }))}
      {inputs.map((text, i) => (
        <text key={"i" + i} x={X[0] - 16} y={layers[0][i]} textAnchor="end" dominantBaseline="middle"
          className="text-xs" fill="var(--color-text)" fillOpacity={0.4 + lit(0) * 0.6}>
          {text}
        </text>
      ))}
      {outputs.map((text, i) => {
        const a = lit(layers.length - 1);
        return (
          <text key={"o" + i} x={X[3] + 16} y={layers[3][i]} dominantBaseline="middle"
            className="text-xs" fill="var(--color-text)" fillOpacity={a} style={{ fontWeight: 500 }}>
            {text}
          </text>
        );
      })}
    </svg>
  );
}
