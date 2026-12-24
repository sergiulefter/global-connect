"use client";

import { useRef, useState } from "react";
import { creditText, pairSummary } from "@/i18n/cardText";
import { formatDate } from "@/i18n/format";
import type { ProjectFactRequest } from "@/shared/query";
import type { ProjectCredit, ProjectFacts } from "@/shared/opportunity";
import type { Labels } from "./condition-labels";
import { previewCount } from "./conversation-state";
import { ResultToggle } from "./ResultToggle";
import { RecordingCard } from "./RecordingCard";
import { Button } from "./Button";

type Copy = Pick<Labels, "names" | "t">;
const size = 10;

/** `full`: in the detail panel, with the titles of the catalogue. */
export function CreditList({ rows, names, t, full = false, all = false }: Copy & { rows: ProjectCredit[]; full?: boolean; all?: boolean }) {
  const [chosen, setExpanded] = useState(false);
  const expanded = all || chosen;
  const [page, setPage] = useState(0);
  const start = useRef<HTMLUListElement>(null);
  const pages = Math.ceil(rows.length / size);
  function show(next: number) {
    // Keep the selected page visible when returning from full-screen mode.
    setExpanded(true);
    setPage(next);
    start.current?.focus({ preventScroll: true });
    start.current?.scrollIntoView({ block: "nearest" });
  }
  return <>
    <ul tabIndex={-1} ref={start} className="answer-grid">
      {rows.slice(page * size, expanded ? (page + 1) * size : previewCount).map((row) => {
        const text = creditText(row, names);
        const note = row.appearanceOnly ? t(row.appearanceOnly === "compilation" ? "history.compilation" : "history.seriesGuest")
          : row.lineup && full ? t("history.lineup") : row.type === "brand_campaign" ? t("history.demo") : null;
        return (
          <li key={row.projectId + ":" + row.participants.map((p) => p.talentId).join("+")} data-flow={row.projectId} className="min-w-0 border-t border-line px-3 py-3">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="min-w-0 text-base font-semibold wrap-anywhere">{full ? names.project(row.projectId) : text.name}</h3>
              <span className="tabular shrink-0 text-right text-xs text-text-subtle">
                <time dateTime={row.startDate}>{formatDate(row.startDate, names.lang)}</time>
                {row.throughDate && <><br />– <time dateTime={row.throughDate}>{formatDate(row.throughDate, names.lang)}</time></>}
              </span>
            </div>
            {!full && text.rest && <p className="line-clamp-2 text-xs text-text-muted" title={text.rest}>{text.rest}</p>}
            <p className="mt-1 text-xs text-text-subtle">{names.enumLabel("projectType", row.type)}</p>
            {note && <p className="text-xs text-text-subtle">{note}</p>}
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
              {text.roles.map((line) => <span key={line}>{line}</span>)}
              {row.sources.map((href) => <a key={href} href={href} target="_blank" rel="noopener noreferrer"
                className="text-text-subtle underline underline-offset-2 wrap-anywhere hover:text-text">
                {t("history.source", { host: new URL(href).hostname.replace(/^www\./, "") })}
              </a>)}
            </p>
          </li>
        );
      })}
    </ul>
    {expanded && pages > 1 && <div className="flex items-center justify-between gap-2">
      <Button size="sm" disabled={!page} onClick={() => show(page - 1)}>{t("history.prev")}</Button>
      <span className="text-xs" aria-live="polite">{t("history.page", { page: page + 1, total: pages })}</span>
      <Button size="sm" disabled={page + 1 === pages} onClick={() => show(page + 1)}>{t("history.next")}</Button>
    </div>}
    <ResultToggle t={t} count={rows.length} expanded={expanded} all={all}
      change={(value) => { setPage(0); setExpanded(value); }} />
  </>;
}

export function ProjectFactList({ request, result, names, t, all }: Copy & { all?: boolean; request: ProjectFactRequest; result: ProjectFacts }) {
  const { credits, via, lineups, archive } = result;
  if (request.kind === "recording") return result.recording
    ? <RecordingCard row={result.recording} talentId={request.talentId} names={names} t={t} />
    : <p className="mt-3 text-sm">{t("recording.unavailable")}</p>;
  const summary = pairSummary(request, result, names);
  return (
    <div className="mt-3 grid min-w-0 gap-3">
      {summary && <p className="text-sm font-medium text-pretty">{summary}</p>}
      {request.kind === "songs" && <p className="text-xs text-text-muted">{t("credits.recordings")}</p>}
      {via && <>
        <h2 className="font-semibold">{t("credits.via", { name: names.talent(via.talentId) })}</h2>
        <CreditList rows={via.credits} names={names} t={t} all={all} />
      </>}
      {!(credits.length || via || summary) && <p className="text-sm">{t(request.kind === "relationship" ? "credits.noLink" : request.withTalentId ? "credits.noDirect" : "credits.empty")}</p>}
      {!!credits.length && !!lineups.length && <h2 className="font-semibold">{t("credits.direct", { n: credits.length })}</h2>}
      <CreditList rows={credits} names={names} t={t} all={all} />
      {(["lineups", "archive"] as const).map((field) => {
        const rows = field === "archive" ? archive : lineups;
        return rows.length > 0 && <section key={field} className="mt-2 grid gap-3">
          <h2 className="font-semibold">{t(`credits.${field}`, { n: rows.length })}</h2>
          <CreditList rows={rows} names={names} t={t} all={all} />
        </section>;
      })}
    </div>
  );
}
