"use client";

import { displayedMembers } from "@/components/displayedMembers";
import { useState } from "react";
import { Check, Columns2, LockKeyhole, RefreshCw, X } from "lucide-react";
import { opportunityName } from "@/i18n/cardText";
import { reasonSentence, riskSentence } from "@/i18n/sentences";
import type { Answer } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Query } from "@/shared/query";
import type { Labels } from "./condition-labels";
import { canReplace, replaceMember, selectedQuery } from "./conversation-state";
import { Button } from "./Button";
import { Panel } from "./Panel";

type Props = Pick<Labels,"t" | "names"> & {
  data: Answer; selected: Opportunity | null; picked: string[];
  change: (q: Query | null, question: string, note?: string) => void;
  clear: () => void; busy: boolean;
};

export function SelectionActions({ data, selected, picked, t, names, change, clear, busy }: Props) {
  const [expanded, expand] = useState(false);
  const [excludeShown, exclude] = useState(false);
  const [note, setNote] = useState("");
  const members = selected && displayedMembers(selected);
  const ids = members?.map((m) => m.id) ?? picked;
  if (!ids.length) return null;
  const title = selected ? opportunityName(selected, names) : names.list(ids.map(names.talent));
  const replace = selected && canReplace(data.query);
  const single = selected && !selected.project && ids.length === 1;
  const alternatives = single || replace;
  const label = t(replace ? "chat.replace" : single ? "chat.exclude" : "chat.actions");
  return <div className="mb-1 rounded-panel bg-stage/60 p-2 text-xs">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-1">
      <Check className="size-4 shrink-0" aria-hidden />
      {/* On a phone the names take the first line and the actions the next one. */}
      <span className="min-w-0 flex-1 font-medium max-md:basis-[calc(100%-2rem)] md:truncate" title={title}>{title}</span>
      <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-control bg-raised px-2 hover:bg-highlight max-md:flex-1 lg:min-h-7"
        aria-expanded={expanded} onClick={() => expand(!expanded)}>
        {alternatives && <RefreshCw className="size-3.5" aria-hidden />}{label}
      </button>
      <button type="button" className="grid size-8 shrink-0 place-items-center rounded-control hover:bg-raised" onClick={clear} aria-label={t("chat.clear")}>
        <X className="size-4" aria-hidden />
      </button>
    </div>
    {expanded && <div className="scrollbar-quiet mt-2 grid max-h-[32dvh] gap-2 overflow-y-auto p-1">
      {alternatives && members && <>
        {replace && <p className="text-text-muted">{t("chat.keep")}</p>}
        <label className="flex min-h-8 items-center gap-2">
          <input type="checkbox" checked={excludeShown} onChange={(e) => exclude(e.target.checked)} />
          {t("chat.excludeShown")}
        </label>
        <input aria-label={t("chat.note")} placeholder={t("chat.note")} maxLength={200} value={note}
          onChange={(e) => setNote(e.target.value)} className="h-9 min-w-0 rounded-control border border-line px-2" />
        <div className="flex flex-wrap gap-2">
          {members.map(({ id, name }) => data.query.anchorType === "talent" && data.query.anchorId === id
            ? <span key={id} className="flex items-center gap-2"><LockKeyhole className="size-3.5" />{name}</span>
            : <Button key={id} size="sm" disabled={busy} onClick={() => {
              const next = replace ? replaceMember(data, selected, id, { excludeShown }) :
                { ...data.query, excludeTalentIds: [...new Set([...data.query.excludeTalentIds,
                  ...(excludeShown ? data.opportunities.map((o) => o.members[0].id) : [id])])] };
              const action = t(replace ? "chat.swapName" : "chat.excludeName", { name });
              const kept = members.filter((m) => m.id !== id).map((m) => m.name);
              const question = [
                kept.length ? t("chat.keepNames", { names: names.list(kept) }) : "",
                action, excludeShown ? t("chat.excludeShown") : "",
              ].filter(Boolean).join(" · ");
              change(next, question, note.trim());
            }}>{t(replace ? "chat.swapName" : "chat.excludeName", { name })}</Button>)}
        </div>
      </>}
      <div className="flex flex-wrap gap-2 border-t border-line pt-2">
        {(["ideas","projects"] as const).map((kind) =>
          <Button size="sm" key={kind} disabled={busy} onClick={() =>
            change(selectedQuery(data, ids, kind), t(`chat.${kind}`) + " · " + names.list(ids.map(names.talent)))}>
            {t(`chat.${kind}`)}
          </Button>)}
      </div>
    </div>}
  </div>;
}

export function CardActions({ o, t, selected, comparing, select, compare, canCompare, disabled }: Pick<Labels,"t"> & {
  o: Opportunity; selected: boolean; comparing: string[]; select: () => void; compare: (ids: string[]) => void;
  canCompare: boolean; disabled: boolean;
}) {
  const checked = comparing.includes(o.id);
  return <div className="flex items-center gap-2 px-2 py-1 text-xs text-text-subtle">
    <button type="button" aria-pressed={selected} disabled={disabled}
      className="flex min-h-11 items-center gap-1.5 rounded-control px-2 hover:bg-raised hover:text-text aria-pressed:text-text lg:min-h-8" onClick={select}>
      <Check aria-hidden className="size-3.5" />{t(selected ? "chat.selected" : "chat.use")}
    </button>
    {canCompare && <button type="button" aria-pressed={checked} disabled={disabled}
      className="flex min-h-11 items-center gap-1.5 rounded-control px-2 hover:bg-raised hover:text-text aria-pressed:bg-raised aria-pressed:text-text lg:min-h-8"
      onClick={() => compare(checked ? [] : [...comparing, o.id])}>
      <Columns2 className="size-3.5" aria-hidden />{t(checked ? "chat.comparing" : "chat.compare")}
    </button>}
  </div>;
}

export function Comparison({ cards, close, names, t }: Pick<Labels,"names" | "t"> & {
  cards: Opportunity[]; close: () => void;
}) {
  return <Panel open onClose={close} title={<h2 className="text-lg font-semibold">{t("chat.compare")}</h2>} closeLabel={t("card.close")}>
    <div className="grid grid-cols-2 gap-3 text-xs [overflow-wrap:anywhere]">
      {cards.map((o) => <div key={o.id} className="sticky top-0 z-10 bg-panel py-2"><h3 className="text-base font-medium">{opportunityName(o, names)}</h3>
        <p className="mt-1 text-xl tabular">{o.score}</p></div>)}
      {cards[0].reasons.map(({component}) => {
        const rows = cards.map((o) => o.reasons.find((r) => r.component === component));
        if (!rows.some((r) => r?.applicable)) return null;
        return <div key={component} className="contents">
          <h4 className="col-span-2 border-t border-line pt-3 font-semibold">{t(`reason.${component}.label`)}</h4>
          {rows.map((r,i) => <div key={cards[i].id} className="grid content-start gap-1 text-text-muted">
            {r?.applicable ? <><span className="font-semibold text-text tabular">{r.points} / {r.maxPoints}</span>
              {reasonSentence(r, cards[i], names)}</> : t("reason.notApplicable")}
          </div>)}
        </div>;
      })}
      {cards.map((o) => <div key={o.id} className="grid content-start gap-3 border-t border-line py-3">
        {o.connectionPaths.map((path, i) => <div key={i}>
          <p className="font-medium">{names.list([names.talent(path.fromId), names.talent(path.toId)])}</p>
          {path.viaTalentId && <p>{t("credits.via", { name: names.talent(path.viaTalentId) })}</p>}
          {path.projectIds.length ? path.projectIds.map((id) => <p key={id} className="mt-1 text-text-muted">{names.project(id)}</p>)
            : <p className="text-text-muted">{t("card.pathNone")}</p>}
        </div>)}
        {o.risks.map((risk,i) => <p key={i}>{riskSentence(risk, names)}</p>)}
        <p>{t("card.unknownCount",{ n: o.unknowns.length })}</p>
      </div>)}
    </div>
  </Panel>;
}
