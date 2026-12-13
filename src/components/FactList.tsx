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
import { ResultRow } from "./ResultRow";

const size = 10;

function Evidence({ fact, names, t, compact = false }: Pick<Labels, "names" | "t"> & { fact: Facts[number]; compact?: boolean }) {
  const { credits, skillIds, audienceSegmentIds } = fact;
  if (!credits.length && !skillIds.length && !audienceSegmentIds.length) return null;
  return (
    <div className={compact ? "mt-2 grid gap-1 text-xs text-text-muted" : "mt-4 grid gap-2 border-t border-line pt-4 text-sm"}>
      {skillIds.length > 0 && <p>{t("filters.skillIds")} · {names.list(skillIds.map(names.skill))}</p>}
      {audienceSegmentIds.length > 0 && <p>{t("filters.audienceSegmentIds")} · {names.list(audienceSegmentIds.map(names.segment))}</p>}
      {credits.length > 0 && <p>{t("history.credits", { n: credits.length })}</p>}
      {!compact && credits.map((credit) => (
        <div className="border-l border-line-strong pl-3" key={credit.projectId}>
          <p>{names.project(credit.projectId)}</p>
          <p className="text-xs text-text-subtle">
            {names.enumLabel("role", credit.role)} · {formatDate(credit.startDate, names.lang)}
            {credit.type === "brand_campaign" && <> · {t("history.demo")}</>}
            {credit.lineup && <> · {t("history.lineup")}</>}
          </p>
        </div>
      ))}
    </div>
  );
}

export function FactList({ rows, meta, names, t }: Labels & { rows: Facts }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Facts[number] | null>(null);
  const close = useCallback(() => setSelected(null), []);
  const start = useRef<HTMLDivElement>(null);
  const pages = Math.ceil(rows.length / size);
  function show(next: number) {
    setPage(next);
    start.current?.scrollIntoView({ block: "nearest" });
    start.current?.focus({ preventScroll: true });
  }
  return (
    <div className="mt-4">
      <div ref={start} tabIndex={-1} className="text-xs text-text-subtle">{t("history.recorded")}</div>
      <ul className="mt-6 flex flex-col gap-1">
        {rows.slice(page * size, (page + 1) * size).map((fact) => {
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
            </li>
          );
        })}
      </ul>
      {pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" disabled={page === 0} onClick={() => show(page - 1)}>{t("history.prev")}</Button>
        <span aria-live="polite" className="text-xs">{t("history.page", { page: page + 1, total: pages })}</span>
        <Button size="sm" disabled={page + 1 === pages} onClick={() => show(page + 1)}>{t("history.next")}</Button>
      </div>}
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
