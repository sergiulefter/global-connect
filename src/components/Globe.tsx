"use client";

import { Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { opportunityName } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import type { Translate } from "@/app/providers";
import type { Meta } from "@/shared/api";
import { attachCamera, type GlobeState } from "./globe-camera";
import { zoomStep } from "./globe-zoom";
import { drawTalent, loadPortraits } from "./globe-portraits";
import { catalogue, type Marker } from "./globe-map";
import type { GlobeDive } from "./globe-paths";

type Props = Omit<GlobeState, "map" | "reduced" | "paused" | "recede"> & {
  meta: Meta; names: Names; t: Translate; title: string; pinned: string | null;
  /** The line above the title; by default the kind of Anchor, or "Query". */
  caption?: string;
  anchorPreview?: ReactNode;
  /** False on a screen with no Composer dock below the stage: the Globe takes its height. */
  dock?: boolean;
  /** Behind the full-screen conversation: decorative, without controls or clicks. */
  background?: boolean;
  /** Progress towards `background`, shared with the conversation column. */
  recede?: MotionValue<number>;
  /** Smooth zoom towards the markers of a newly arrived answer. */
  dive?: GlobeDive | null;
};

export function Globe({ meta, names, t, title, pinned, caption, anchorPreview, dock = true, background = false, recede, dive = null, ...props }: Props) {
  const { hero, decorative, answer, activeId, detail, onPin, onOpen } = props;
  const effectiveDecorative = !!decorative || background;
  const canvas = useRef<HTMLCanvasElement>(null);
  const loader = useRef<ReturnType<typeof loadPortraits> | null>(null);
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null);
  const lastDive = useRef<string | null>(null);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion() ?? false;
  const map = useMemo(() => catalogue(meta, names, t), [meta, names, t]);
  const beside = useMotionValue(0);
  const progress = recede ?? beside;
  const opacity = useTransform(progress, [0, 1], [1, 0]);
  const visibility = useTransform(progress, (p) => p < 1 ? "visible" : "hidden");
  const fading = { inert: background, style: { opacity, visibility } };
  const receding = useMemo(() => recede && (() => recede.get()), [recede]);
  useEffect(() => recede?.on("change", () => camera.current?.update()), [recede]);
  const state = useRef<GlobeState>({ ...props, decorative: effectiveDecorative, recede: receding, paused, reduced, map });
  useEffect(() => {
    const heroChanged = hero !== state.current.hero;
    const becameBackground = background && !state.current.decorative;
    state.current = { ...props, decorative: effectiveDecorative, recede: receding, paused, reduced, map };
    if (heroChanged) camera.current?.reset(hero ? "all" : "zoom");
    else if (becameBackground) camera.current?.reset("zoom");
    camera.current?.update();
  });
  useEffect(() => {
    // Coming back from behind the conversation frames the answer again.
    if (!dive || background) {
      lastDive.current = null;
      return;
    }
    if (effectiveDecorative || detail || lastDive.current === dive.key) return;
    lastDive.current = dive.key;
    camera.current?.diveTo(dive.depth, dive.towards, { force: !!recede?.get() });
  }, [dive, effectiveDecorative, background, recede, detail]);
  useEffect(() => {
    const instance = attachCamera(canvas.current!, () => state.current, () => loader.current);
    camera.current = instance;
    return () => {
      instance.destroy();
      camera.current = null;
    };
  }, []);
  const anchor = answer?.anchor;
  const talent = anchor?.type === "talent" ? map.markers.find((m) => m.kind === "talent" && m.id === anchor.id) : undefined;
  const portrait = useRef<HTMLCanvasElement>(null);
  // The Anchor can change before or after its portrait finishes loading.
  const paintPortrait = useEffectEvent((loaded?: Marker) => {
    if (!talent || (loaded && loaded !== talent)) return;
    const ctx = portrait.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 256, 256);
    drawTalent(ctx, talent, 128, 128, 80, map);
  });
  useEffect(() => { paintPortrait(); }, [talent]);
  useEffect(() => {
    const portraits = loadPortraits(map, () => camera.current?.update(), (marker) => paintPortrait(marker));
    loader.current = portraits;
    return () => {
      loader.current = null;
      portraits.destroy();
    };
  }, [map]);
  const controls = [
    { icon: Plus, text: t("globe.zoomIn"), action: "in" },
    { icon: Minus, text: t("globe.zoomOut"), action: "out" },
    { icon: RotateCcw, text: t("globe.resetView"), action: "reset" },
  ];
  const rotationLabel = t(paused ? "globe.play" : "globe.pause");
  const selected = answer?.opportunities.find((o) => o.id === activeId);
  return (
    <div className={`absolute inset-x-0 top-0 flex flex-col ${dock ? "bottom-0" : "bottom-4"}`}>
      <div className={`relative min-h-0 flex-1 transition-[margin-top] duration-(--duration-base) ease-out ${!hero ? "mt-24" : decorative ? "" : "max-lg:mt-16"}`}>
        <canvas
          ref={canvas}
          inert={effectiveDecorative}
          aria-hidden={effectiveDecorative}
          tabIndex={effectiveDecorative ? undefined : 0}
          aria-label={effectiveDecorative ? undefined : t("globe.keyboard")}
          className={`absolute inset-0 size-full object-cover object-top text-xs ${effectiveDecorative ? "pointer-events-none" : "touch-none focus-visible:-outline-offset-4"}`}
        />
      </div>
      {!hero && answer && (
        <motion.div {...fading} className={`absolute top-6 flex flex-col items-center text-center ${anchorPreview ? "inset-x-4 z-10 xl:inset-x-6" : "inset-x-28"}`}>
          {/* Equal side tracks keep the Anchor centred even when its summary wraps. */}
          <div className={anchorPreview ? "grid h-14 w-full grid-cols-[minmax(0,1fr)_fit-content(48%)_minmax(0,1fr)] grid-rows-1 items-center gap-x-3 xl:gap-x-4" : "max-w-full"}>
            <div className="col-start-2 flex min-w-0 items-center gap-4">
              {talent && (
                <canvas key={talent.id} ref={portrait} width={256} height={256} aria-hidden="true"
                  className="-m-3.5 size-20 shrink-0" />
              )}
              <div className={talent ? "min-w-0 text-left" : "min-w-0"}>
                <div className="globe-caption text-text-muted">
                  {caption ?? (anchor ? names.enumLabel("anchorType", anchor.type) : t("globe.query"))}
                </div>
                <h2 className="mt-2 truncate text-xl font-semibold" title={title}>{title}</h2>
              </div>
            </div>
            {anchorPreview}
          </div>
          <span className="mt-3 size-3 rounded-full border border-text bg-stage ring-4 ring-mark" />
        </motion.div>
      )}
      {recede && (
        <motion.div aria-hidden style={{ opacity: recede }}
          className={`explore-mask pointer-events-none absolute top-0 right-0 -left-(--thread) max-lg:hidden ${dock ? "bottom-0" : "-bottom-4"}`} />
      )}
      {decorative ? (
        !reduced && (
          <button type="button" className="absolute top-4 left-4 grid size-11 place-items-center rounded-full border border-line bg-glass text-text-muted hover:bg-raised hover:text-text md:top-auto md:right-6 md:bottom-6 md:left-auto"
            title={rotationLabel} aria-label={rotationLabel} onClick={() => setPaused(!paused)}>
            {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
          </button>
        )
      ) : (
        <motion.div {...fading} className="glass absolute top-4 left-4 flex divide-x divide-line rounded-full lg:top-1/2 lg:right-6 lg:left-auto lg:-translate-y-1/2 lg:flex-col lg:divide-x-0 lg:divide-y">
          {controls.map(({ icon: Icon, text, action }) => (
            <button key={action} className="grid size-11 place-items-center rounded-full text-text-muted hover:bg-raised hover:text-text"
              title={text} aria-label={text}
              // Blurring the Composer on press moves the controls before the click lands.
              onMouseDown={(e) => {
                if (hero && e.button === 0) e.preventDefault();
              }}
              onClick={(e) => {
                if (hero) e.currentTarget.focus({ preventScroll: true });
                if (action === "reset") camera.current?.resetView();
                else camera.current?.zoom(action === "in" ? zoomStep : -zoomStep);
              }}>
              <Icon className="size-4" aria-hidden />
            </button>
          ))}
        </motion.div>
      )}
      {!detail && selected && (
        <motion.div {...fading} className="mx-6 mt-2 flex shrink-0 items-center justify-center gap-3 text-xs">
          <span className="truncate text-text-muted">{opportunityName(selected, names)}</span>
          {pinned === selected.id && <button className="shrink-0 py-2 text-text-muted" onClick={() => onPin(selected.id)}>{t("card.release")}</button>}
          <button className="shrink-0 rounded-full border border-line-strong bg-panel px-4 py-2 hover:bg-raised" onClick={() => onOpen(selected.id)}>
            {t("card.openDetail")}
          </button>
        </motion.div>
      )}
    </div>
  );
}
