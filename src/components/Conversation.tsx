import { ArrowUpRight, AudioLines, CornerDownRight, Orbit, UsersRound, Waypoints } from "lucide-react";
import type { ReactNode } from "react";
import type { Translate } from "@/app/providers";
import type { MessageKey } from "@/i18n/messages";
import { countOf } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import type { InterpretAnswer, Meta } from "@/shared/api";
import { asksForWritingCredits } from "@/shared/songwriting";
import type { Query } from "@/shared/query";
import { querySentence } from "@/i18n/describe";
import { previewCount, type Turn } from "./conversation-state";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { RankedCards } from "./RankedCards";
import { ResultToggle } from "./ResultToggle";
import { FactList } from "./FactList";
import { ProjectFactList } from "./ProjectFactList";
import type { Labels } from "./condition-labels";
import type { SearchProgress } from "./search-progress";

export function Welcome({ t, aiOn, resume, fill, filters, meta }: {
  t: Translate; aiOn: boolean; resume: ReactNode; fill: (text: string) => void; filters: () => void; meta: Meta | null;
}) {
  return (
    <div data-flow="" className="answer-text m-auto w-full py-6 md:px-3">
      <Orbit className="mb-6 size-10 text-text-muted" strokeWidth={1.3} aria-hidden />
      <h1 className="text-xl font-semibold text-balance lg:text-2xl">{t("ask.greeting")}</h1>
      <p className="mt-3 max-w-sm text-base text-pretty text-text-subtle">{t(aiOn ? "chat.intro" : "chat.manual")}</p>
      {meta && <p className="mt-3 text-xs text-text-muted lg:hidden">{t("chat.counts", { people: meta.talents.length, projects: meta.projects.length })}</p>}
      <div className="mt-8 grid gap-2">
        {aiOn ? [Waypoints, AudioLines, UsersRound].map((Icon, i) => {
          const question = t((["ask.example1", "ask.example2", "ask.example3"] as const)[i]);
          return <button key={question} type="button" onClick={() => fill(question)}
            className="group flex min-h-14 items-center gap-3 rounded-panel border border-line bg-mark/40 px-4 py-3 text-left text-base transition-colors hover:bg-highlight">
            <Icon className="size-5 shrink-0 text-text-subtle group-hover:text-text" strokeWidth={1.6} aria-hidden />
            <span className="flex-1 text-pretty">{question}</span>
            <ArrowUpRight aria-hidden className="size-4 text-text-subtle group-hover:text-text" />
          </button>;
        }) : <button className="min-h-11 rounded-panel bg-text text-base font-medium text-text-on-light" onClick={filters}>{t("ask.filters")}</button>}
      </div>
      {resume && <div className="mt-5">{resume}</div>}
    </div>
  );
}

export function Question({ text, note }: { text: string; note?: string }) {
  return <div data-flow="" className="ml-auto w-fit answer-text max-w-[94%] rounded-panel bg-raised px-4 py-3 text-base whitespace-pre-wrap [overflow-wrap:anywhere]">
    {text}
    {note && <p className="mt-1 text-xs text-text-subtle">{note}</p>}
  </div>;
}

export function Replies({ turn, t, names }: Pick<Labels,"t" | "names"> & { turn: Turn }) {
  return turn.replies.map(({ text, labels }, i) => <div key={i} className="mt-6 grid gap-2">
    <Question text={text} />
    <p className="text-xs text-text-muted">{t(labels.length > 1 ? "chat.compare" : "chat.selected")} · {names.list(labels)}</p>
  </div>);
}

type PriorProps = Labels & {
  turns: Turn[];
  restore: (turn: Turn, cardId?: string) => void;
  expand: (turn: Turn, expanded: boolean) => void;
};

export function PriorTurns({ turns, restore, expand, ...labels }: PriorProps) {
  const { t, names, meta } = labels;
  if (!turns.length) return null;
  return <ol className="mb-6 grid gap-6">
    {turns.map((turn, i) => {
      const row = turn.order.find(([id]) => id === turn.pinned);
      const selection = row ? row.slice(1) : turn.picked;
      const n = turn.order.length;
      const heading = turn.paused ? t("history.paused") : querySentence(turn.query, names, meta, t);
      const countText = turn.paused || !n ? "" : t(n === 1 ? "chat.summaryOne" : "chat.summary", { n: countOf(n, names) });
      const display = { expanded: turn.expanded, change: (value: boolean) => expand(turn, value) };
      const data = turn.answer;
      return <li key={i} className="min-w-0 border-b border-line pb-4">
        <TurnHeading turn={turn} />
        <p className="answer-text text-base font-medium">{heading}</p>
        {turn.notApplied && turn.notApplied.length > 0 && (
          <p className="mt-1 text-xs text-text-muted">{t("answer.notApplied", { text: names.list(turn.notApplied) })}</p>
        )}
        {countText && <p className="mt-1 text-xs text-text-subtle">{countText}</p>}
        {data?.facts ? <FactList rows={data.facts} {...labels} display={display} /> :
          data?.projectFacts && turn.query.projectFacts ?
            <ProjectFactList result={data.projectFacts} request={turn.query.projectFacts} t={t} names={names} /> :
          data?.opportunities.length ?
            <RankedCards data={data} labels={labels} display={display} open={(id) => restore(turn, id)} /> :
          !data && <>
            <ol className="mt-2 divide-y divide-line">
              {turn.order.slice(0, turn.expanded ? n : previewCount).map(([id,...members], index) =>
                <li key={index} className="py-2 text-base">{turn.query.resultType === "projects" ? names.project(id) :
                  names.list((members.length ? members : [id]).map(names.talent))}</li>)}
            </ol>
            <ResultToggle t={t} count={n} {...display} />
          </>}
        {!!selection.length && !turn.replies.length &&
          <p className="mt-2 text-xs text-text-muted">{t("chat.selected")} · {names.list(selection.map(names.talent))}</p>}
        <Replies turn={turn} t={t} names={names} />
        <button type="button" className="mt-2 flex min-h-11 items-center gap-2 rounded-control px-2 text-xs text-text-muted hover:bg-raised hover:text-text lg:min-h-8"
          title={t("chat.restore")} onClick={() => restore(turn)}>
          <CornerDownRight className="size-4" aria-hidden />{t("chat.restore")}
        </button>
      </li>;
    })}
  </ol>;
}

export function TurnHeading({ turn }: { turn: Turn }) {
  if (!turn.question) return null;
  return <div className="mb-4">
    <Question text={turn.question} note={turn.note} />
  </div>;
}

export type AskWarning = InterpretAnswer["warnings"][number];
export type AskState =
  | { status: "idle"; warnings: AskWarning[]; nearest?: Query[]; refusedQuestion?: string; submitted?: Query }
  | { status: "busy"; progress: SearchProgress }
  | { status: "error"; code: string };

/** True when Interpret refused or could not start from an unknown name: keep current filters and skip search. */
export function isRefusal(result: InterpretAnswer): boolean {
  return result.warnings.some((w) => w.code === "out_of_scope" || (w.code === "unknown_start" && !result.query.unverified.length));
}

export function AskStatus({
  ask,
  meta,
  names,
  t,
  onChooseNearest,
}: {
  ask: AskState;
  meta: Meta | null;
  names: Names | null;
  t: Translate;
  onChooseNearest: (query: Query) => void;
}) {
  if (ask.status === "error") {
    return (
      <div className="mt-2">
        <Notice kind="error">{t(`errors.${ask.code}` as MessageKey)}</Notice>
      </div>
    );
  }
  if (ask.status !== "idle" || ask.warnings.length === 0) return null;
  const nearest = ask.nearest ?? [];
  const writing = ask.refusedQuestion && asksForWritingCredits(ask.refusedQuestion);
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        {ask.warnings.map((w, i) => (
          <Notice key={`${w.code}|${w.params.name ?? ("reason" in w.params ? w.params.reason : "")}|${i}`} kind="info">
            {w.code === "out_of_scope"
              ? writing && w.params.reason === "missing_credits"
                ? t("warnings.songwriting")
                : t((w.params.reason ? `warnings.${w.params.reason}` : "warnings.out_of_scope") as MessageKey)
              : t(`warnings.${w.code}`, { name: w.params.name })}
          </Notice>
        ))}
      </div>
      {nearest.length > 0 && meta && names && (
        <div className="flex flex-wrap gap-1.5">
          {nearest.map((q, i) => {
            const label = querySentence(q, names, meta, t);
            return (
              <Button
                key={i}
                variant="secondary"
                size="sm"
                className="h-auto min-h-11 py-1.5 text-left whitespace-normal lg:min-h-8"
                onClick={() => onChooseNearest(q)}
              >
                {label}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
