"use client";

import { useRef, useState } from "react";
import { formatDate } from "@/i18n/format";
import type { Facts } from "@/shared/opportunity";
import type { Labels } from "./condition-labels";
import { Button } from "./Button";

const size = 10;

export function FactList({ rows, meta, names, t }: Labels & { rows: Facts }) {
  const [page, setPage] = useState(0);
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
      <ul className="mt-4 grid gap-2">
        {rows.slice(page * size, (page + 1) * size).map(({ talentId, credits, skillIds, audienceSegmentIds }) => {
          const talent = meta.talents.find((row) => row.id === talentId);
          const division = meta.divisions.find((row) => row.id === talent?.divisionId);
          return (
            <li key={talentId} className="rounded-control border border-line bg-panel p-4">
              <h2 className="font-semibold">{names.talent(talentId)}</h2>
              <p className="mt-1 text-xs text-text-muted">
                {talent && names.enumLabel("talentType", talent.type)} · {division?.name}
              </p>
              {skillIds.length > 0 && <p className="mt-2 text-sm">{t("filters.skillIds")} · {names.list(skillIds.map(names.skill))}</p>}
              {audienceSegmentIds.length > 0 && <p className="mt-2 text-sm">{t("filters.audienceSegmentIds")} · {names.list(audienceSegmentIds.map(names.segment))}</p>}
              {credits.length > 0 && (
                <details className="mt-2 text-sm" open={credits.length <= 3}>
                  <summary className="cursor-pointer py-1 text-text-muted">{t("history.credits", { n: credits.length })}</summary>
                  {credits.map((credit) => (
                    <div className="mt-2 border-l border-line-strong pl-3" key={credit.projectId}>
                      <p>{names.project(credit.projectId)}</p>
                      <p className="text-xs text-text-subtle">
                        {names.enumLabel("role", credit.role)} · {formatDate(credit.startDate, names.lang)}
                        {credit.type === "brand_campaign" && <> · {t("history.demo")}</>}
                        {credit.lineup && <> · {t("history.lineup")}</>}
                      </p>
                    </div>
                  ))}
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" disabled={page === 0} onClick={() => show(page - 1)}>{t("history.prev")}</Button>
        <span aria-live="polite" className="text-xs">{t("history.page", { page: page + 1, total: pages })}</span>
        <Button size="sm" disabled={page + 1 === pages} onClick={() => show(page + 1)}>{t("history.next")}</Button>
      </div>}
    </div>
  );
}
