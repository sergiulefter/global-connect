"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Answer } from "@/shared/api";
import { limit, readConversation, sameQuery, sameResults, saveConversation, snapshot, type Turn } from "./conversation-state";

type Pending = { clarification?: Turn["clarification"]; question: string; note?: string; notApplied?: string[]; restore?: Turn; expectedVersion?: number };

export function useConversation() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const pending = useRef<Pending | null>(null);
  const current = turns.at(-1);
  const [draft, setDraft] = useState("");
  const [comparing, compare] = useState<string[]>([]);
  const [notice, notify] = useState<"chat.stale" | "chat.unchanged" | "chat.clarify" | "chat.locked" | null>(null);

  useEffect(() => {
    if (turns.length) saveConversation(turns);
  }, [turns]);

  function begin(next: Pending) {
    pending.current = next;
    compare([]);
    notify(null);
  }

  function record(data: Answer, openFirst: boolean) {
    const next = pending.current;
    const history = turns.length ? turns : readConversation();
    const last = history.at(-1);
    const resume = next?.restore ?? (!next && last && sameQuery(last.query, data.query) ? last : undefined);
    const stale = (resume && !sameResults(resume, data)) ||
      (next?.expectedVersion !== undefined && next.expectedVersion !== data.dataVersion);
    const previous = !stale && resume ? resume : undefined;
    const pinned = previous?.pinned ?? (openFirst && !stale ? data.opportunities[0]?.id ?? null : null);
    const turn: Turn = {
      expanded: previous?.expanded ?? false, replies: previous?.replies ?? [], answer: data,
      ...snapshot(data), query: data.query, paused: !!data.query.unverified.length || data.warnings.includes("campaign_history_unavailable"),
      clarification: resume?.clarification ?? next?.clarification,
      question: resume?.question ?? next?.question ?? "",
      notApplied: resume?.notApplied ?? next?.notApplied ?? [],
      note: resume?.note ?? next?.note, pinned, picked: previous?.picked ?? [], page: previous?.page ?? 0,
    };
    const prior = resume && last && sameQuery(resume.query, last.query) ? history.slice(0, -1) :
      resume || turns.length ? history : [];
    setTurns([...prior, turn].slice(-limit));
    if (stale) notify("chat.stale");
    else if (!resume && last && prior.length && sameQuery(last.query, data.query)) notify("chat.unchanged");
    if (next?.question) setDraft("");
    pending.current = null;
    return pinned;
  }

  const select = useCallback((patch: Partial<Pick<Turn,"pinned" | "picked" | "page" | "expanded" | "replies">>) => {
    setTurns((all) => all.length ? [...all.slice(0,-1), { ...all[all.length - 1], ...patch }] : all);
  }, []);

  function expand(turn: Turn, expanded: boolean) {
    setTurns((all) => all.map((item) => item === turn ? { ...item, expanded, page: expanded ? item.page : 0 } : item));
  }

  function clear() {
    pending.current = null;
    setTurns([]);
    setDraft("");
    notify(null);
    compare([]);
    saveConversation([]);
  }
  return { turns, current, draft, setDraft, comparing, compare, notice, notify, begin, record, select, expand, clear };
}
