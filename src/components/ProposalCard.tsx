"use client";

import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Translate } from "@/app/providers";
import type { Lang, MessageKey } from "@/i18n/messages";
import type { Meta } from "@/shared/api";
import type { Proposal } from "@/shared/proposal";
import { Badge } from "./Badge";
import { divisionVar } from "./division";
import { Notice } from "./Notice";
import { proposalRows, shownValue, type ShownValue } from "./proposal-rows";

/** A date and time, as the card shows when a Proposal was made or decided. */
export function formatMoment(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function Value({
  value,
  marked = false,
}: {
  value: ShownValue;
  marked?: boolean;
}) {
  return (
    <span
      className={`inline-flex max-w-full min-w-0 items-start gap-2 ${marked ? "-mx-2 rounded-control bg-mark px-2 font-medium text-text" : ""}`}
    >
      {value.divisionIndex !== undefined && value.divisionIndex >= 0 && (
        <span
          aria-hidden
          className="mt-1 size-2 shrink-0 rounded-full"
          style={{ background: divisionVar(value.divisionIndex) }}
        />
      )}
      <span className="min-w-0 break-words">{value.text}</span>
    </span>
  );
}

/**
 * One Proposal (screens/edit.md): summary, badges, "Now" and "Proposed"
 * side by side with the changed values marked, Reason and Source, then
 * the decision buttons (Pending) or the decision and its date (History).
 */
export function ProposalCard({
  p,
  meta,
  t,
  lang,
  notice,
  actions,
  number,
  selected = false,
  onSelect,
  onHover,
}: {
  p: Proposal;
  meta: Meta;
  t: Translate;
  lang: Lang;
  /** A refusal of the last decision, shown on the card. */
  notice?: string | null;
  /** The buttons of a pending Proposal; a decided one shows its decision instead. */
  actions?: ReactNode;
  /** The position in the list, as the Globe numbers it. */
  number: number;
  /** The Proposal the Globe shows. */
  selected?: boolean;
  onSelect?: () => void;
  onHover?: (on: boolean) => void;
}) {
  const rows = proposalRows(p);
  const enumLabel = (list: string, value: string) =>
    t(`enum.${list}.${value}` as MessageKey);
  const titleId = `proposal-${p.id}`;

  return (
    // Flat inside the glass panel (design-system.md, rule 4); the selected one is marked.
    <article
      id={`card-${p.id}`}
      aria-labelledby={titleId}
      aria-current={selected || undefined}
      onClick={onSelect}
      onFocusCapture={onSelect}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      className={`scroll-mt-4 rounded-panel border p-4 transition-colors duration-150 ${
        selected ? "border-line-strong bg-mark" : "border-line hover:bg-mark"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="tabular mr-1 text-xs font-medium text-text-muted">
          {String(number).padStart(2, "0")}
        </span>
        <Badge>{enumLabel("proposalAction", p.action)}</Badge>
        <Badge>{enumLabel("proposalEntity", p.entity)}</Badge>
        <Badge>
          {p.origin === "ai"
            ? t("card.aiLabel")
            : enumLabel("proposalOrigin", p.origin)}
        </Badge>
        <span className="tabular ml-auto text-xs text-text-subtle">
          {formatMoment(p.createdAt, lang)}
        </span>
      </div>

      <h3 id={titleId} className="mt-3 text-md font-medium text-balance">
        {p.summary}
      </h3>

      {rows.length > 0 && (
        <table className="mt-4 w-full table-fixed border-collapse text-xs">
          <thead>
            <tr className="text-left text-xs tracking-wider text-text-subtle uppercase">
              <th scope="col" className="w-[30%] pb-2 font-medium md:w-[24%]">
                <span className="sr-only">{t("edit.field")}</span>
              </th>
              <th scope="col" className="pb-2 pl-3 font-medium">
                {t("edit.now")}
              </th>
              <th scope="col" className="pb-2 pl-3 font-medium">
                {t("edit.proposed")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.field} className="border-t border-line align-baseline">
                <th
                  scope="row"
                  className="py-2 pr-3 text-left text-xs font-normal text-text-muted"
                >
                  {t(`proposal.field.${row.field}` as MessageKey)}
                </th>
                <td className="py-2 pl-3 text-text-muted">
                  {p.action === "add" ? (
                    i === 0 ? (
                      <span className="text-text-subtle">
                        {t("edit.notExists")}
                      </span>
                    ) : null
                  ) : (
                    <Value
                      value={shownValue(
                        p.entity,
                        row.field,
                        row.before,
                        meta,
                        lang,
                      )}
                    />
                  )}
                </td>
                <td className="py-2 pl-3">
                  {p.action === "remove" ? (
                    i === 0 ? (
                      <span className="text-text-subtle">
                        {t("edit.removed")}
                      </span>
                    ) : null
                  ) : (
                    <Value
                      value={shownValue(
                        p.entity,
                        row.field,
                        row.after,
                        meta,
                        lang,
                      )}
                      marked={row.changed}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-text-subtle">{t("edit.reason")}</dt>
        <dd className="text-text-muted">{p.reason}</dd>
        <dt className="text-text-subtle">{t("edit.source")}</dt>
        <dd className="text-text-muted">{p.source}</dd>
      </dl>

      {notice && (
        <div className="mt-4">
          <Notice kind="error">{notice}</Notice>
        </div>
      )}

      {p.status === "pending" ? (
        actions && (
          <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>
        )
      ) : (
        <p className="mt-6 flex items-center gap-2 border-t border-line pt-4 text-xs text-text-muted">
          {p.status === "approved" ? (
            <Check aria-hidden className="size-3.5" />
          ) : (
            <X aria-hidden className="size-3.5" />
          )}
          {t(p.status === "approved" ? "edit.approvedOn" : "edit.rejectedOn", {
            date: p.decidedAt ? formatMoment(p.decidedAt, lang) : "",
          })}
        </p>
      )}
    </article>
  );
}
