"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useRef } from "react";
import { animateComposerGlobe } from "./composer-globe";

export function SendIcon({ busy, large = false }: { busy: boolean; large?: boolean }) {
  const globe = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (busy && globe.current) return animateComposerGlobe(globe.current);
  }, [busy]);

  return (
    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center">
      <ArrowUp strokeWidth={2.25}
        className={`col-start-1 row-start-1 ${large ? "size-5" : "size-4"} transition-[opacity,scale] duration-(--duration-base) ease-out ${busy ? "scale-75 opacity-0" : ""}`} />
      <canvas ref={globe} width={72} height={72}
        className={`col-start-1 row-start-1 size-6 transition-[opacity,scale] duration-(--duration-base) ease-out ${busy ? "" : "scale-75 opacity-0"}`} />
    </span>
  );
}
