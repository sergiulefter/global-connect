"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { opportunityName } from "@/i18n/cardText";
import { projectAudienceNote, rankingSummary } from "@/i18n/ranking";
import { reasonSentence, riskSentence } from "@/i18n/sentences";
import type { Opportunity } from "@/shared/opportunity";
import { Badge } from "./Badge";
import type { Labels } from "./condition-labels";
import { Panel } from "./Panel";

type Props = Pick<Labels, "names" | "t"> & {
  cards: Opportunity[];
  compact: boolean;
  close: () => void;
};

// In a single conversation surface, leave the results available for the second choice.
export function ComparisonStrip({ first, names, t, close }: Omit<Props, "cards" | "compact"> & { first: Opportunity }) {
  const name = opportunityName(first, names);
  return <div className="flex shrink-0 items-center gap-2 border-b border-line bg-mark px-4 py-2 md:px-6">
    <div role="status" className="min-w-0 flex-1 text-xs">
      <div className="flex items-center gap-2">
        <Badge>{t("chat.compareCount", { n: 1 })}</Badge>
        <span className="truncate font-semibold" title={name}>{name}</span>
      </div>
      <p className="mt-1 text-text-muted">{t("chat.comparing")}</p>
    </div>
    <button type="button" className="grid size-11 shrink-0 place-items-center rounded-control hover:bg-raised"
      onClick={close} aria-label={t("card.close")}><X aria-hidden className="size-4" /></button>
  </div>;
}

function cycleFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab") return;
  const items = event.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
  const first = items[0], last = items[items.length - 1];
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

export function Comparison({ cards, close, compact, names, t }: Props) {
  const content = useRef<HTMLDivElement>(null);
  const waiting = cards.length === 1;
  const complete = cards.length === 2;
  const title = t("chat.compareTitle");
  const sharedWarning = complete && cards[0].capacityWarning === cards[1].capacityWarning
    ? cards[0].capacityWarning : undefined;

  useLayoutEffect(() => {
    if (complete) content.current?.scrollIntoView({ block: "start" });
  }, [complete]);

  return <Panel open={complete || (waiting && !compact)} modal={complete} belowHeader={!compact} onClose={close}
    closeLabel={t("card.close")} label={title} onKeyDown={complete ? cycleFocus : undefined}
    title={<h2 className="flex min-h-9 flex-wrap items-center gap-3 text-lg font-semibold">
      {title}
      <Badge>{t("chat.compareCount", { n: cards.length })}</Badge>
    </h2>}>
    {!!cards.length && <div ref={content} tabIndex={0}
      className="grid grid-cols-2 gap-3 text-xs focus-visible:-outline-offset-2 [overflow-wrap:anywhere]">
      {cards.map((o) => <div key={o.id} className="sticky top-0 z-10 bg-panel py-2">
        <h3 className="text-base font-medium">{opportunityName(o, names)}</h3>
        <p className="mt-1 text-xl tabular">{o.score}</p>
      </div>)}
      {waiting && <div role="status" className="sticky top-0 z-10 grid place-items-center rounded-panel border border-dashed border-line-strong bg-panel p-3 text-center text-text-muted">
        <span className="sr-only">{opportunityName(cards[0], names)}</span>
        {t("chat.comparing")}
      </div>}
      {complete && <div className="col-span-2 grid gap-1 text-pretty tabular">
        <h4 className="font-semibold">{t("card.comparisonTitle")}</h4>
        <p className="text-text-muted">{rankingSummary(cards[0], cards[1], names)}</p>
      </div>}
      {sharedWarning && <p className="col-span-2 text-pretty text-text-muted">
        {sharedWarning === "unknown" && cards[0].project ? t("card.bothUnconfirmed") : t(`capacity.${sharedWarning}`)}
      </p>}
      {cards.map(o => {
        const note = projectAudienceNote(o, names);
        const warning = !sharedWarning && o.capacityWarning;
        if (!note && !warning) return null;
        return <p key={o.id} className="col-span-2 text-pretty text-text-muted">
          <span className="font-medium text-text">{opportunityName(o, names)}</span>{" · "}
          {note} {warning && t(`capacity.${warning}`)}
        </p>;
      })}
      {cards[0].reasons.map(({component}) => {
        const rows = cards.map((o) => o.reasons.find((r) => r.component === component));
        if (!rows.some((r) => r?.applicable) && rows[0]?.points === rows.at(-1)?.points) return null;
        return <div key={component} className="contents">
          <h4 className="col-span-2 border-t border-line pt-3 font-semibold">{t(`reason.${component}.label`)}</h4>
          {rows.map((r,i) => <div key={cards[i].id} className={`grid content-start gap-1 text-text-muted ${waiting ? "col-span-2" : ""}`}>
            {r && <><span className="font-semibold text-text tabular">{r.points} / {r.maxPoints}</span>
              {r.applicable ? reasonSentence(r, cards[i], names) : t("card.neutralPoints")}</>}
          </div>)}
        </div>;
      })}
      {cards.map((o) => <div key={o.id} className={`grid content-start gap-3 border-t border-line py-3 ${waiting ? "col-span-2" : ""}`}>
        {o.connectionPaths.map((path, i) => <div key={i}>
          <p className="font-medium">{names.list([names.talent(path.fromId), names.talent(path.toId)])}</p>
          {path.viaTalentId && <p>{t("credits.via", { name: names.talent(path.viaTalentId) })}</p>}
          {path.projectIds.length ? path.projectIds.map((id) => <p key={id} className="mt-1 text-text-muted">{names.project(id)}</p>)
            : <p className="text-text-muted">{t("card.pathNone")}</p>}
        </div>)}
        {o.risks.map((risk,i) => <p key={i}>{riskSentence(risk, names)}</p>)}
        <p>{t("card.unknownCount",{ n: o.unknowns.length })}</p>
      </div>)}
    </div>}
  </Panel>;
}
