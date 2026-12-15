"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp, type Translate } from "@/app/providers";
import type { MessageKey } from "@/i18n/messages";
import { modelProviderAnswerSchema, type ModelProviderBody } from "@/shared/aiStatus";
import { errorBodySchema } from "@/shared/errors";
import { HostedAccessDialog } from "./HostedAccessDialog";
import { SegmentedControl } from "./SegmentedControl";

async function requestProvider(next?: ModelProviderBody) {
  const response = await fetch("/api/ai/provider", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    ...(next && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }),
  });
  const body: unknown = await response.json();
  if (!response.ok) throw new Error(errorBodySchema.parse(body).error.code);
  return modelProviderAnswerSchema.parse(body);
}

function providerError(error: unknown): MessageKey {
  if (error instanceof Error) {
    switch (error.message) {
      case "hosted_limited": return "errors.hosted_limited";
      case "hosted_denied": return "errors.hosted_denied";
      case "hosted_disabled": return "errors.hosted_disabled";
    }
  }
  return "nav.modelError";
}

/** Confirm the browser actually kept the cookie before changing the active model. */
export function ModelProviderControl({ t }: { t: Translate }) {
  const { provider, setProvider } = useApp();
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [expires, setExpires] = useState<number | null>(null);
  const requests = useRef({ revision: 0, saving: false });

  const refresh = useCallback(async (next?: ModelProviderBody) => {
    const state = requests.current;
    if (state.saving) return;
    const id = ++state.revision;
    let problem: MessageKey = "nav.modelError";
    if (next) {
      state.saving = true;
      setPending(true);
      setError(null);
      // A lost response can still have set the cookie. Read it back even on failure.
      try { await requestProvider(next); } catch (e) { problem = providerError(e); }
    }
    try {
      const confirmed = await requestProvider();
      if (state.revision !== id) return;
      setProvider(confirmed.provider);
      setExpires(confirmed.provider === "hosted" ? Date.now() + confirmed.expiresInMs : null);
      if (confirmed.provider === "hosted") setAsking(false);
      setError(next && confirmed.provider !== next.provider ? problem : null);
    } catch {
      if (state.revision !== id) return;
      setError(problem);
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

  useEffect(() => {
    if (expires === null) return;
    const timer = window.setTimeout(() => void refresh(), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires, refresh]);

  if (!provider && !error && !asking) return null;
  return (
    <div className="relative shrink-0" aria-busy={pending}>
      {provider ? (
        <SegmentedControl
          label={t("nav.model")}
          value={provider}
          onChange={(next) => {
            if (next === provider && !error) return;
            if (next === "local") void refresh({ provider: "local" });
            else {
              setError(null);
              setAsking(true);
            }
          }}
          options={[
            // The modal already blocks interaction. Keep its trigger focusable when it closes.
            { value: "local", label: t("nav.modelLocal"), disabled: pending && !asking },
            { value: "hosted", label: t("nav.modelHosted"), disabled: pending && !asking },
          ]}
        />
      ) : (
        <button type="button" className="h-9 px-2 text-xs" onClick={() => void refresh()}>
          {t("nav.modelRetry")}
        </button>
      )}
      {asking ? (
        <HostedAccessDialog t={t} pending={pending} error={error}
          onSubmit={(password) => void refresh({ provider: "hosted", password })}
          onCancel={() => { setAsking(false); setError(provider ? null : "nav.modelError"); }} />
      ) : error && (
        <div role="alert" className="absolute right-0 top-full z-30 mt-1 w-48 rounded-control border border-line bg-panel p-2 text-xs text-text shadow-float">
          {t(error)}
        </div>
      )}
    </div>
  );
}
