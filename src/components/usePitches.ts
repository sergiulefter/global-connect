import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getPitch } from "@/app/api-client";
import { useApp } from "@/app/providers";
import type { Answer, PitchBody } from "@/shared/api";
import { canPitch, type Opportunity } from "@/shared/opportunity";
import type { PitchConstraint } from "@/shared/pitchConstraints";
import type { PitchState } from "./CardDetail";

type Revision = NonNullable<PitchBody["revise"]>;

export function usePitches(opened: Opportunity | null, data: Answer | null) {
  const { aiOn, provider, lang } = useApp();
  const key = `${provider}|${opened?.id}|${data?.dataVersion}|${lang}|${JSON.stringify(data?.query)}`;
  const [pitches, setPitches] = useState<Record<string, PitchState>>({});
  const active = useRef(new Map<string, AbortController>());
  const pitch = pitches[key];

  useEffect(() => {
    const requests = active.current;
    return () => {
      requests.forEach(controller => controller.abort());
      requests.clear();
    };
  }, []);

  const run = useCallback(async (revision?: Revision) => {
    if (!aiOn || !provider || !opened || !data || !canPitch(opened) || active.current.has(key)) return;
    const controller = new AbortController();
    active.current.set(key, controller);
    const update = (change: (state?: PitchState) => PitchState) =>
      setPitches(all => ({ ...all, [key]: change(all[key]) }));
    if (revision || pitch) {
      update(state => state?.status === "ready" ? { ...state, revising: true, reviseError: null, retry: undefined }
        : { status: "loading" });
    }
    try {
      const next = await getPitch(opened, data.query, data.dataVersion, lang, revision, controller.signal);
      if (controller.signal.aborted) return;
      update(state => {
        const previous = state?.status === "ready" ? state.versions : [];
        return { status: "ready", versions: [...previous, next], shown: previous.length, revising: false, reviseError: null };
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = error instanceof ApiError ? error.code : "internal";
      update(state => state?.status === "ready" ? { ...state, revising: false, reviseError: code, retry: revision }
        : { status: "error", code });
    } finally {
      // A retry can already be in progress when the aborted fetch settles.
      if (active.current.get(key) === controller) active.current.delete(key);
    }
  }, [aiOn, provider, opened, data, key, lang, pitch]);

  useEffect(() => {
    if (pitch) return;
    // Defer until mount settles so Strict Mode cannot submit twice.
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
  }, [pitch, run]);

  function stop(id: string) {
    const request = active.current.get(id);
    if (!request) return;
    request.abort();
    active.current.delete(id);
    setPitches(all => {
      const state = all[id];
      return { ...all, [id]: state?.status === "ready" ? { ...state, revising: false } : { status: "stopped" } };
    });
  }

  return {
    key, pitch,
    stop: () => stop(key),
    stopAll: () => active.current.forEach((_, id) => stop(id)),
    retry: () => void run(pitch?.status === "ready" ? pitch.retry : undefined),
    revise(request: string, constraints: PitchConstraint[]) {
      if (pitch?.status !== "ready" || pitch.revising) return;
      void run({ idea: pitch.versions[pitch.shown].pitch, constraints, request });
    },
    show(index: number) {
      if (pitch?.status !== "ready" || pitch.revising) return;
      const shown = Math.max(0, Math.min(index, pitch.versions.length - 1));
      setPitches(all => ({ ...all, [key]: { ...pitch, shown, reviseError: null, retry: undefined } }));
    },
  };
}
