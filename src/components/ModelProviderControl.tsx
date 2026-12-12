"use client";

import { useEffect, useState } from "react";
import type { Translate } from "@/app/providers";
import { modelProviderBodySchema, type ModelProviderBody } from "@/shared/aiStatus";
import { SegmentedControl } from "./SegmentedControl";

type Provider = ModelProviderBody["provider"];

/**
 * Local model or hosted LLM, for every AI job. Hidden: the header shows it
 * only after Alt + click on the AI Switch. The server keeps the choice.
 */
export function ModelProviderControl({ t }: { t: Translate }) {
  const [provider, setProvider] = useState<Provider | null>(null);

  useEffect(() => {
    fetch("/api/ai/provider")
      .then((r) => r.json())
      .then((json) => {
        const read = modelProviderBodySchema.safeParse(json);
        if (read.success) setProvider(read.data.provider);
      })
      .catch(() => undefined);
  }, []);

  const choose = (next: Provider) => {
    setProvider(next);
    fetch("/api/ai/provider", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: next }),
    })
      .then((r) => r.json())
      .then((json) => {
        const read = modelProviderBodySchema.safeParse(json);
        if (read.success) setProvider(read.data.provider);
      })
      .catch(() => undefined);
  };

  if (provider === null) return null;
  return (
    <SegmentedControl
      label={t("nav.model")}
      value={provider}
      onChange={choose}
      options={[
        { value: "local", label: t("nav.modelLocal") },
        { value: "hosted", label: t("nav.modelHosted") },
      ]}
    />
  );
}
