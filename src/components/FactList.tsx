"use client";

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDate, formatReach } from "@/i18n/format";
import type { Facts } from "@/shared/opportunity";
import type { Labels } from "./condition-labels";
import { TalentSummary } from "./AnchorPreview";
import { Button } from "./Button";
import { TalentUnit } from "./OpportunityCard";
import { Panel } from "./Panel";
import { ResultToggle, type ResultDisplay } from "./ResultToggle";
import { previewCount } from "./conversation-state";
import { ResultRow } from "./ResultRow";

export const factPageSize = 10;

export function Evidence({ fact, names, t, compact = false }: Pick<Labels, "names" | "t"> & { fact: Facts[number]; compact?: boolean }) {
  const { credits, skillIds, audienceSegmentIds } = fact;
  if (!credits.length && !skillIds.length && !audienceSegmentIds.length) return null;
  return (
    <div className={compact ? "mt-2 grid gap-1 text-xs text-text-muted" : "mt-4 grid gap-2 border-t border-line pt-4 text-sm"}>
      {skillIds.length > 0 && <p>{t("filters.skillIds")} · {names.list(skillIds.map(names.skill))}</p>}
      {audienceSegmentIds.length > 0 && <p>{t("filters.audienceSegmentIds")} · {names.list(audienceSegmentIds.map(names.segment))}</p>}
      {credits.length > 0 && <p className="font-medium">{t("history.credits", { n: credits.length })}</p>}
      {compact && credits.length > 0 && (
        <p className="truncate">{names.project(credits[0].projectId)} · {names.enumLabel("role", credits[0].role)} · {credits[0].startDate.slice(0, 4)}</p>
      )}
      {!compact && credits.map((credit) => (
        <article className="grid min-w-0 gap-1 border-l-2 border-line-strong py-1 pl-3" key={credit.projectId}>
          <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-subtle">
            <time dateTime={credit.startDate}>{formatDate(credit.startDate, names.lang)}</time>
            <span>{credit.appearanceOnly === "compilation" ? t("history.compilation")
              : credit.appearanceOnly === "series_guest" ? t("history.seriesGuest") : names.enumLabel("projectType", credit.type)}</span>
            {credit.type === "brand_campaign" && <span>{t("history.demo")}</span>}
          </div>
          <h3 className="font-semibold [overflow-wrap:anywhere]">{names.project(credit.projectId)}</h3>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-xs">
            {[{ talentId: fact.talentId, role: credit.role }, ...credit.collaborators].map((row) => (
              <div key={row.talentId} className="contents">
                <dt className="[overflow-wrap:anywhere]">{names.talent(row.talentId)}</dt>
                <dd className="text-right text-text-muted">{names.enumLabel("role", row.role)}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-text-muted">
            {credit.lineup ? <span>{t("history.lineup")}</span> : credit.collaborators.length > 0 && <span>{t("history.direct")}</span>}
            {credit.sources.map((href) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-text [overflow-wrap:anywhere]">
                {t("history.source", { host: new URL(href).hostname.replace(/^www\./, "") })}
              </a>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

export function FactList({ rows, meta, names, t, selection, display }: Labels & {
  rows: Facts; display?: ResultDisplay; selection?: { picked: string[]; page: number; show: (page: number) => void; toggle: (id: string) => void };
}) {
  const [localPage, setPage] = useState(0);
  const collapsed = display && !display.expanded;
  const page = collapsed ? 0 : selection?.page ?? localPage;
  const [selected, setSelected] = useState<Facts[number] | null>(null);
  const close = useCallback(() => setSelected(null), []);
  const start = useRef<HTMLDivElement>(null);
  const pages = Math.ceil(rows.length / factPageSize);
  function show(next: number) {
    setPage(next);
    selection?.show(next);
    start.current?.scrollIntoView({ block: "nearest" });
    start.current?.focus({ preventScroll: true });
  }
  return (
    <div className="mt-4">
      <div ref={start} tabIndex={-1} className="text-xs text-text-subtle">{t("history.recorded")}</div>
      <ul className="mt-6 flex flex-col gap-1">
        {rows.slice(page * factPageSize, collapsed ? previewCount : (page + 1) * factPageSize).map((fact) => {
          const talent = meta.talents.find((row) => row.id === fact.talentId);
          const name = names.talent(fact.talentId);
          const division = meta.divisions.find((row) => row.id === talent?.divisionId);
          return (
            <li key={fact.talentId}>
              <ResultRow label={t("ask.aboutAnchor", { name })} onOpen={() => setSelected(fact)}>
                <h2 className="flex items-baseline text-base font-semibold">
                  {talent ? <TalentUnit talent={talent} meta={meta} names={names} t={t} /> : name}
                </h2>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-subtle">
                  {talent?.reach != null && <span className="tabular">{t("card.reach", { reach: formatReach(talent.reach, names.lang) })}</span>}
                  <span>{division?.name}</span>
                </div>
                <Evidence fact={fact} names={names} t={t} compact />
              </ResultRow>
              {selection && <button type="button" aria-pressed={selection.picked.includes(fact.talentId)}
                disabled={selection.picked.length >= 3 && !selection.picked.includes(fact.talentId)}
                onClick={() => selection.toggle(fact.talentId)}
                className="mb-1 min-h-11 rounded-control px-3 text-xs text-text-subtle hover:bg-raised aria-pressed:bg-raised aria-pressed:text-text disabled:opacity-40 lg:min-h-8">
                {t(selection.picked.includes(fact.talentId) ? "chat.removeName" : "chat.pickName", { name })}
              </button>}
            </li>
          );
        })}
      </ul>
      {!collapsed && pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" disabled={page === 0} onClick={() => show(page - 1)}>{t("history.prev")}</Button>
        <span aria-live="polite" className="text-xs">{t("history.page", { page: page + 1, total: pages })}</span>
        <Button size="sm" disabled={page + 1 === pages} onClick={() => show(page + 1)}>{t("history.next")}</Button>
      </div>}
      {display && <ResultToggle t={t} count={rows.length} expanded={display.expanded}
        change={(expanded) => { setPage(0); display.change(expanded); }} />}
      {/* Keep the panel outside the scrolling result list. Only the opened Talent needs a profile request. */}
      {selected && createPortal(
        <Panel open onClose={close} closeLabel={t("card.close")}
          title={<h2 className="text-xl font-semibold">{names.talent(selected.talentId)}</h2>}>
          <TalentSummary key={selected.talentId} id={selected.talentId} names={names} t={t} />
          <Evidence fact={selected} names={names} t={t} />
        </Panel>,
        document.body,
      )}
    </div>
  );
}
