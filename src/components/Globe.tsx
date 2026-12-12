"use client";

import { Circle, Diamond, Minus, Mouse, Move, Pause, Play, Plus, RotateCcw, Square } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { Names } from "@/i18n/sentences";
import type { Translate } from "@/app/providers";
import type { Meta } from "@/shared/api";
import { attachCamera, type GlobeState } from "./globe-camera";
import { zoomStep } from "./globe-zoom";
import { drawTalent, loadPortraits } from "./globe-portraits";
import { catalogue, type Marker } from "./globe-map";
import { divisionVar } from "./division";

type Props = Omit<GlobeState, "map" | "reduced" | "paused"> & {
  meta: Meta; names: Names; t: Translate; title: string; pinned: string | null; aiOn: boolean;
  /** The line above the title; by default the kind of Anchor, or "Query". */
  caption?: string;
  /** False on a screen with no Composer dock below the stage: the Globe takes its height. */
  dock?: boolean;
};

function CatalogueKey({ meta, t, aiOn }: Pick<Props, "meta" | "t" | "aiOn">) {
  const counts = [
    { icon: Circle, label: t("ask.groupTalent"), n: meta.talents.length },
    { icon: Diamond, label: t("ask.groupProject"), n: meta.projects.length },
    { icon: Square, label: t("ask.groupBrand"), n: meta.brands.length },
  ];
  return (
    <div className="globe-key pointer-events-none absolute top-[13%] left-[5%] w-[25%] origin-[40%_50%]">
      <h1 className="globe-heading font-semibold">
        {t("globe.heading")}<br /><span className="text-text-subtle">{t("globe.subheading")}</span>
      </h1>
      <p className="mt-4 max-w-56 text-base text-balance text-text-muted">{t(aiOn ? "globe.select" : "globe.manual")}</p>
      <dl className="mt-8 w-48">
        {counts.map(({ icon: Icon, label, n }) => (
          <div key={label} className="flex items-center justify-between border-t border-line py-3 last:border-b">
            <dt className="flex items-center gap-3 text-xs text-text-muted"><Icon aria-hidden className="size-3" />{label}</dt>
            <dd className="tabular text-base font-medium">{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Globe({ meta, names, t, title, pinned, aiOn, caption, dock = true, ...props }: Props) {
  const { hero, answer, activeId, detail, onPin, onOpen } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion() ?? false;
  const map = useMemo(() => catalogue(meta, names, t), [meta, names, t]);
  const state = useRef<GlobeState>({ ...props, paused, reduced, map });
  useEffect(() => {
    if (hero !== state.current.hero) camera.current?.reset(hero ? "all" : "zoom");
    state.current = { ...props, paused, reduced, map };
    camera.current?.update();
  });
  useEffect(() => {
    const instance = attachCamera(canvas.current!, () => state.current);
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
    drawTalent(ctx, talent, 128, 128, 80);
  });
  useEffect(() => { paintPortrait(); }, [talent]);
  useEffect(() => loadPortraits(map, (marker) => {
    paintPortrait(marker);
    camera.current?.update();
  }), [map]);
  const controls = [
    { icon: Plus, text: t("globe.zoomIn"), action: "in" },
    { icon: Minus, text: t("globe.zoomOut"), action: "out" },
    { icon: RotateCcw, text: t("disc.resetView"), action: "reset" },
    ...(hero && !reduced ? [{
      icon: paused ? Play : Pause, text: t(paused ? "globe.play" : "globe.pause"), action: "rotation",
    }] : []),
  ];
  function handleCamera(action: string) {
    if (action === "rotation") {
      setPaused(!paused);
      if (paused) camera.current?.reset();
    } else if (action === "reset") camera.current?.reset();
    else camera.current?.zoom(action === "in" ? zoomStep : -zoomStep);
  }
  const selected = answer?.opportunities.find((o) => o.id === activeId);
  return (
    <div className={`globe-stage absolute inset-x-0 top-0 flex flex-col ${!dock ? "bottom-4" : hero && aiOn ? "bottom-28" : "bottom-0"}`}>
      <div className={`relative min-h-0 flex-1 ${hero ? "" : "mt-24"}`}>
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label={t("globe.keyboard")}
          className="absolute inset-0 size-full touch-none text-xs focus-visible:-outline-offset-4"
        />
      </div>
      {hero ? <CatalogueKey meta={meta} t={t} aiOn={aiOn} /> : answer && (
        <div className="absolute inset-x-28 top-6 flex flex-col items-center text-center">
          <div className="flex max-w-full items-center gap-4">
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
          <span className="mt-3 size-3 rounded-full border border-text bg-stage ring-4 ring-mark" />
        </div>
      )}
      <div className="glass absolute top-1/2 right-6 flex -translate-y-1/2 flex-col divide-y divide-line rounded-full">
        {controls.map(({ icon: Icon, text, action }) => (
          <button key={action} className="grid size-11 place-items-center rounded-full text-text-muted hover:bg-raised hover:text-text"
            title={text} aria-label={text} onClick={() => handleCamera(action)}>
            <Icon className="size-4" aria-hidden />
          </button>
        ))}
      </div>
      {hero && (
        <>
          <div className="globe-key pointer-events-none absolute bottom-6 left-[5%] grid origin-top-right gap-2 text-xs text-text-muted">
            <p className="globe-caption mb-1 text-text-subtle">{t("globe.divisions")}</p>
            {meta.divisions.map((d, i) => (
              <div key={d.id} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ backgroundColor: divisionVar(i) }} />{d.name}
              </div>
            ))}
          </div>
          <div className="globe-key pointer-events-none absolute right-6 bottom-6 grid origin-[65%_0] gap-2 text-xs text-text-subtle">
            <span className="flex items-center gap-2"><Move className="size-4" />{t("globe.rotate")}</span>
            <span className="flex items-center gap-2"><Mouse className="size-4" />{t("globe.wheel")}</span>
          </div>
        </>
      )}
      {hero && (
        <span className="globe-pan pointer-events-none absolute bottom-6 left-6 rounded-full bg-stage px-3 py-2 text-xs text-text-muted">
          {t("globe.pan")}
        </span>
      )}
      {!detail && selected && (
        <div className="mx-6 mt-2 flex shrink-0 items-center justify-center gap-3 text-xs">
          <span className="truncate text-text-muted">{selected.members.map((m) => m.name).join(" · ")}</span>
          {pinned === selected.id && <button className="shrink-0 py-2 text-text-muted" onClick={() => onPin(selected.id)}>{t("card.release")}</button>}
          <button className="shrink-0 rounded-full border border-line-strong bg-panel px-4 py-2 hover:bg-raised" onClick={() => onOpen(selected.id)}>
            {t("card.openDetail")}
          </button>
        </div>
      )}
    </div>
  );
}
