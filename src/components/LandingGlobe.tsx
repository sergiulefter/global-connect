"use client";

import { useReducedMotion } from "motion/react";
import { memo, useEffect, useMemo, useRef } from "react";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import type { Meta } from "@/shared/api";
import { attachCamera, type GlobeState } from "./globe-camera";
import { catalogue, type GlobeAnswer } from "./globe-map";
import { loadPortraits } from "./globe-portraits";

const noop = () => {};

/**
 * The Globe of the Ask screen, driven by the landing story instead of the
 * pointer: same map, same drawing, no camera controls. The page scrolls over
 * it, so the canvas takes no pointer events (a wheel would zoom it).
 */
export const LandingGlobe = memo(function LandingGlobe({ meta, names, t, answer, activeId, detail, turning, dive, glow, named }: {
  meta: Meta; names: Names; t: Translate;
  answer: GlobeAnswer | null; activeId: string | null; detail: boolean;
  /** The catalogue turns slowly while no answer holds the eye. */
  turning: boolean;
  /** While the model works, the camera goes `depth` times closer, towards the markers `towards`. */
  dive: { depth: number; towards?: string[] } | null;
  /** Project → Talent links lit while the model reads them. */
  glow?: [string, string][];
  /** Markers whose names always show. */
  named?: string[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loader = useRef<ReturnType<typeof loadPortraits> | null>(null);
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null);
  const reduced = useReducedMotion() ?? false;
  const map = useMemo(() => catalogue(meta, names, t), [meta, names, t]);
  const next: GlobeState = {
    map, answer, activeId, detail, glow, named, reduced, hero: false, decorative: true, landing: true, paused: !turning,
    onHover: noop, onPin: noop, onOpen: noop, onSelect: noop,
  };
  const state = useRef(next);
  useEffect(() => {
    state.current = next;
    camera.current?.update();
  });
  useEffect(() => {
    const instance = attachCamera(canvas.current!, () => state.current, () => loader.current);
    camera.current = instance;
    return () => {
      instance.destroy();
      camera.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = camera.current;
    if (!instance) return;
    if (dive) instance.diveTo(dive.depth, dive.towards);
    else instance.reset("zoom");
  }, [dive]);
  useEffect(() => {
    const portraits = loadPortraits(map, () => camera.current?.update());
    loader.current = portraits;
    return () => {
      loader.current = null;
      portraits.destroy();
    };
  }, [map]);
  return (
    <div className="absolute inset-0">
      <canvas ref={canvas} aria-hidden inert className="pointer-events-none absolute inset-0 size-full text-xs" />
    </div>
  );
});
