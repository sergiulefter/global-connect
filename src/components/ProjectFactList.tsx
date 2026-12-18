"use client";

import { useRef, useState } from "react";
import { formatDate } from "@/i18n/format";
import type { ProjectFactRequest } from "@/shared/query";
import type { ProjectCredit, ProjectFacts } from "@/shared/opportunity";
import type { Labels } from "./condition-labels";
import { previewCount } from "./conversation-state";
import { ResultToggle } from "./ResultToggle";
import { Button } from "./Button";

type Copy = Pick<Labels, "names" | "t">;
const size = 10;

export function CreditList({ rows, names, t }: Copy & { rows: ProjectCredit[] }) {
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const start = useRef<HTMLUListElement>(null);
  const pages = Math.ceil(rows.length / size);
  function show(next: number) {
    setPage(next);
    start.current?.focus({ preventScroll: true });
    start.current?.scrollIntoView({ block: "nearest" });
  }
  return <>
    <ul tabIndex={-1} ref={start} className="grid gap-3">
      {rows.slice(page * size, expanded ? (page + 1) * size : previewCount).map((row) => (
        <li key={row.projectId + ":" + row.participants.map((p) => p.talentId).join("+")} className="grid min-w-0 gap-2 rounded-panel border border-line bg-raised p-4">
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-subtle">
            <time dateTime={row.startDate}>{formatDate(row.startDate, names.lang)}</time>
            <span>{names.enumLabel("projectType", row.type)}</span>
            {row.type === "brand_campaign" && <span>{t("history.demo")}</span>}
            {row.lineup && <span>{t("history.lineup")}</span>}
            {row.appearanceOnly && <span>{t(row.appearanceOnly === "compilation" ? "history.compilation" : "history.seriesGuest")}</span>}
          </div>
          <h3 className="font-semibold [overflow-wrap:anywhere]">{names.project(row.projectId)}</h3>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-1 text-sm">
            {row.participants.map(({ talentId, role }) => (
              <div className="contents" key={talentId}>
                <dt>{names.talent(talentId)}</dt>
                <dd className="text-right text-text-muted">{names.enumLabel("role", role)}</dd>
              </div>
            ))}
          </dl>
          {row.sources.map((href) => <a key={href} href={href} target="_blank" rel="noopener noreferrer"
            className="text-xs text-text-muted underline underline-offset-2 [overflow-wrap:anywhere]">
            {t("history.source", { host: new URL(href).hostname.replace(/^www\./, "") })}
          </a>)}
        </li>
      ))}
    </ul>
    {expanded && pages > 1 && <div className="flex items-center justify-between gap-2">
      <Button size="sm" disabled={!page} onClick={() => show(page - 1)}>{t("history.prev")}</Button>
      <span className="text-xs" aria-live="polite">{t("history.page", { page: page + 1, total: pages })}</span>
      <Button size="sm" disabled={page + 1 === pages} onClick={() => show(page + 1)}>{t("history.next")}</Button>
    </div>}
    <ResultToggle t={t} count={rows.length} expanded={expanded}
      change={(value) => { setPage(0); setExpanded(value); }} />
  </>;
}

export function ProjectFactList({ request, result, names, t }: Copy & { request: ProjectFactRequest; result: ProjectFacts }) {
  const { credits, via, lineups, archive } = result;
  const scope = [request.projectId && names.project(request.projectId), request.guestOnly && t("credits.guests"),
    request.castOnly && t("credits.castOnly"),
    request.from && t("filters.from") + " " + formatDate(request.from, names.lang),
    request.to && t("filters.to") + " " + formatDate(request.to, names.lang)].filter(Boolean);
  return (
    <div className="mt-4 grid min-w-0 gap-3">
      {scope.length > 0 && <p className="text-sm">{scope.join(" · ")}</p>}
      <p className="text-xs text-text-subtle">{t("history.recorded")}</p>
      {request.kind === "songs" && <p className="text-xs text-text-muted">{t("credits.recordings")}</p>}
      {via && <>
        <h2 className="font-semibold">{t("credits.via", { name: names.talent(via.talentId) })}</h2>
        <CreditList rows={via.credits} names={names} t={t} />
      </>}
      {!(credits.length || via) && <p className="text-sm">{t(request.withTalentId ? "credits.noDirect" : "credits.empty")}</p>}
      <CreditList rows={credits} names={names} t={t} />
      {(["lineups", "archive"] as const).map((field) => {
        const rows = field === "archive" ? archive : lineups;
        return rows.length > 0 && <section key={field} className="mt-2 grid gap-3">
          <h2 className="font-semibold">{t(`credits.${field}`, { n: rows.length })}</h2>
          <CreditList rows={rows} names={names} t={t} />
        </section>;
      })}
    </div>
  );
}
