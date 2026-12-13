"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp, type Translate } from "@/app/providers";
import { modelProviderBodySchema, type ModelProviderBody } from "@/shared/aiStatus";
import { SegmentedControl } from "./SegmentedControl";

type Provider = ModelProviderBody["provider"];

async function requestProvider(next?: Provider): Promise<Provider> {
  const response = await fetch("/api/ai/provider", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    ...(next && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: next }),
    }),
  });
  if (!response.ok) throw new Error("Model Provider request failed");
  return modelProviderBodySchema.parse(await response.json()).provider;
}

/** Confirm the browser actually kept the cookie before changing the active model. */
export function ModelProviderControl({ t }: { t: Translate }) {
  const { provider, setProvider } = useApp();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const requests = useRef({ revision: 0, saving: false });

  const refresh = useCallback(async (next?: Provider) => {
    const state = requests.current;
    if (state.saving) return;
    const id = ++state.revision;
    if (next) {
      state.saving = true;
      setPending(true);
      setFailed(false);
      // A lost response can still have set the cookie. Read it back even on failure.
      await requestProvider(next).catch(() => undefined);
    }
    try {
      const confirmed = await requestProvider();
      if (state.revision !== id) return;
      setProvider(confirmed);
      setFailed(next !== undefined && confirmed !== next);
    } catch {
      if (state.revision !== id) return;
      setFailed(true);
      if (next) setProvider(null);
    } finally {
      if (next && state.revision === id) {
        state.saving = false;
        setPending(false);
      }
    }
  }, [setProvider]);

  useEffect(() => {
    const state = requests.current;
    const sync = () => { void refresh(); };
    sync();
    window.addEventListener("focus", sync);
    return () => {
      state.revision++;
      window.removeEventListener("focus", sync);
    };
  }, [refresh]);

  if (!provider && !failed) return null;
  return (
    <div className="relative shrink-0" aria-busy={pending}>
      {provider ? (
        <SegmentedControl
          label={t("nav.model")}
          value={provider}
          onChange={(next) => { if (next !== provider || failed) void refresh(next); }}
          options={[
            { value: "local", label: t("nav.modelLocal"), disabled: pending },
            { value: "hosted", label: t("nav.modelHosted"), disabled: pending },
          ]}
        />
      ) : (
        <button type="button" className="h-9 px-2 text-xs" onClick={() => void refresh()}>
          {t("nav.modelRetry")}
        </button>
      )}
      {failed && (
        <div role="alert" className="absolute right-0 top-full z-30 mt-1 w-48 rounded-control border border-line bg-panel p-2 text-xs text-text shadow-float">
          {t("nav.modelError")}
        </div>
      )}
    </div>
  );
}
