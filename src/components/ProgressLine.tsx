import { isPreparing, subscribePreparation } from "@/app/preparation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Translate } from "@/app/providers";
import type { MessageKey } from "@/i18n/messages";
import type { SearchProgress } from "./search-progress";

type ProgressKind = SearchProgress | "proposals" | "pitch" | "revision";

const messages = {
  people: ["ask.progress", "ask.criteria", "ask.profiles", "ask.connections", "ask.shortlist"],
  projects: ["ask.projects", "ask.formats", "ask.openProjects", "ask.criteria", "ask.placements"],
  ideas: ["ask.ideasProgress", "ask.partners", "ask.formats", "ask.connections", "ask.concepts"],
  groups: ["ask.groups", "ask.profiles", "ask.combinations", "ask.connections", "ask.teams"],
  facts: ["ask.history", "ask.credits", "ask.criteria", "ask.records", "ask.evidence"],
  search: ["ask.searching", "ask.criteria", "ask.details", "ask.options", "ask.results"],
  proposals: ["edit.progress", "edit.changes", "edit.names", "edit.details", "edit.review"],
  pitch: ["card.pitchDrafting", "card.pitchAngle", "card.pitchDetails", "card.pitchStory", "card.pitchWords"],
  revision: ["card.pitchWriting", "card.pitchRevisit", "card.pitchAngle", "card.pitchRewrite", "card.pitchWords"],
} satisfies Record<ProgressKind, MessageKey[]>;

function RotatingLabel({ kind, t }: { kind: ProgressKind; t: Translate }) {
  const labels = messages[kind];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % labels.length), 3500);
    return () => window.clearInterval(timer);
  }, [labels]);
  return <span key={index} className="progress-label">{t(labels[index])}</span>;
}

export function ProgressLine({ kind, t, className, announce = true, local = true }: {
  kind: ProgressKind | null;
  t: Translate;
  className: string;
  announce?: boolean;
  local?: boolean;
}) {
  const preparing = useSyncExternalStore(subscribePreparation, isPreparing, () => false) && local;
  const busy = kind !== null || preparing;
  return (
    <div
      data-busy={busy}
      className={`grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out ${
        busy ? "grid-rows-[1fr] opacity-100 motion-safe:delay-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <span className="sr-only" role="status" aria-atomic="true">{announce && (preparing ? t("ai.preparing") : kind && t(messages[kind][0]))}</span>
      <div className="min-h-0 overflow-clip" aria-hidden="true">
        <div className={`flex items-center gap-3 text-xs font-medium text-text-muted ${className}`}>
          {preparing ? t("ai.preparing") : kind && <RotatingLabel key={kind} kind={kind} t={t} />}
          <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-meter-track">
            <span className="composer-sweep block h-full w-1/2" />
          </span>
        </div>
      </div>
    </div>
  );
}
