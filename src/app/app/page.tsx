"use client";

import { displayedMembers } from "@/components/displayedMembers";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion, useTransform, type MotionStyle } from "motion/react";
import { Columns2, Globe2, History, Maximize2, MessageSquare, Plus, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Backdrop } from "@/components/Backdrop";
import { AnchorPreview } from "@/components/AnchorPreview";
import { Button } from "@/components/Button";
import type { PitchConstraint } from "@/shared/pitchConstraints";
import type { PitchState } from "@/components/CardDetail";
import { useConversation } from "@/components/useConversation";
import { CardFlow } from "@/components/CardFlow";
import { DetailPane, DetailSteps } from "@/components/DetailPane";
import { useFullChat } from "@/components/useFullChat";
import { followUp, previousRoster, replacementChoices } from "@/components/followUp";
import { previewCount, readConversation, replaceMember, sameQuery, sameResults, selectedQuery, snapshot, type Turn } from "@/components/conversation-state";
import { campaignReply, clarificationReply, scopeReason } from "@/components/clarification";
import { AskStatus, Clarification, GroupChoices, ReplyOption, isRefusal, PriorTurns, Question, Replies, TurnHeading, Welcome, type AskState, type AskWarning } from "@/components/Conversation";
import { CardActions, Comparison, SelectionActions } from "@/components/SelectionActions";
import { Composer } from "@/components/Composer";
import { queryProgress, searchProgress } from "@/components/search-progress";
import { seasonName } from "@/components/globe-map";
import { globeFocus } from "@/components/globe-paths";
import { Globe } from "@/components/Globe";
import { divisionVar } from "@/components/division";
import { EmptyState } from "@/components/EmptyState";
import { ProjectFactList } from "@/components/ProjectFactList";
import { FactDetail, FactList, factPageSize } from "@/components/FactList";
import { FilterChip, FilterChipRow } from "@/components/FilterChip";
import { Header } from "@/components/Header";
import { Notice } from "@/components/Notice";
import { RankedCards } from "@/components/RankedCards";
import { divisionIndexOf } from "@/components/OpportunityCard";
import { Panel } from "@/components/Panel";
import { peopleView } from "@/components/people-view";
import { canPitch } from "@/shared/opportunity";
import { IdeaFormats } from "@/components/IdeaFormats";
import { CapacityNote } from "@/components/CapacityNote";
import { PositionShortage } from "@/components/Positions";
import { anchorLabel, chipsFor, resetField, type ChipField } from "@/components/query-chips";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Select, type SelectItem } from "@/components/Select";
import { Skeleton } from "@/components/Skeleton";
import { answerText, countOf, opportunityName } from "@/i18n/cardText";
import { describeQuery } from "@/i18n/describe";
import type { MessageKey } from "@/i18n/messages";
import { makeNames } from "@/i18n/sentences";
import { defaultQuery, type Answer, type Meta } from "@/shared/api";
import { fillQueryDefaults, anchorTypeSchema, type AnchorType, type Query } from "@/shared/query";
import { ApiError, getMeta, getOpportunities, getPitch, interpret } from "@/app/api-client";
import { useApp } from "@/app/providers";

const FiltersPanel = dynamic(() => import("@/components/FiltersPanel").then((m) => m.FiltersPanel));
const CardDetailTitle = dynamic(() => import("@/components/CardDetail").then((m) => m.CardDetailTitle), {
  loading: () => <Skeleton className="h-8 w-3/4" />,
});
const CardDetail = dynamic(() => import("@/components/CardDetail").then((m) => m.CardDetail), {
  loading: () => <Skeleton className="h-48 w-full" />,
});

const PANEL_FIELDS: ChipField[] = [
  "condition", "intent", "simultaneous", "goal", "differentDivisions", "profile", "connectionPreference", "roleSlots", "positions", "groupConditions", "unverified",
  "period",
  "collaboration", "pairHistory",
  "includeExternal",
  "talentTypes",
  "divisionIds",
  "genreIds",
  "audienceSegmentIds",
  "skillIds",
  "roles",
  "platforms",
  "energyLevels",
  "communicationStyles",
  "projectType",
  "budget",
  "additionalTalentIds", "excludeTalentIds", "nonMusic", "ideaConstraints",
];

const LG = "(min-width: 1024px)";
const subscribeLg = (cb: () => void) => {
  const m = window.matchMedia(LG);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export default function AskPage() {
  const { t, lang, setLang, provider, aiOn, setAiOn, focusChat, setFocusChat, query, savedQuery, setQuery: commitQuery, restored, recentQuestions, addRecentQuestion } = useApp();
  const chat = useConversation();
  const [mapOpen, showMap] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const questionId = useRef(0);
  const reduce = useReducedMotion();
  const isLg = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => true);

  /* ---------- data ---------- */
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getMeta()
      .then((m) => {
        if (!alive) return;
        setMeta(m);
        setMetaError(null);
      })
      .catch((e) => {
        if (!alive) return;
        setMetaError(e instanceof ApiError ? e.code : "internal");
      });
    return () => {
      alive = false;
    };
  }, []);
  const names = useMemo(() => (meta ? makeNames(meta, lang) : null), [meta, lang]);

  // An address with anchorType and anchorId starts from that Anchor.
  useEffect(() => {
    if (!restored) return;
    const params = new URLSearchParams(window.location.search);
    const type = params.get("anchorType");
    const id = params.get("anchorId");
    if (type && id && (anchorTypeSchema.options as readonly string[]).includes(type)) {
      commitQuery(defaultQuery(type as AnchorType, id));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [restored, commitQuery]);

  const view = query && peopleView(query);
  const queryKey = query && view !== "browse" ? JSON.stringify(query) : null;

  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | { firstIdea: Query } | null>(null);
  const focusMode = isLg && focusChat;
  const [answer, setAnswer] = useState<{ key: string; data: Answer } | null>(null);
  const [runError, setRunError] = useState<{ key: string; code: string } | null>(null);
  const received = useEffectEvent((data: Answer) => {
    const selected = chat.record(data, typeof openId === "object" && !!openId);
    setPinnedId(selected);
    setOpenId((prev) => {
      if (typeof prev === "object" && prev) return data.opportunities.length ? prev : null;
      return typeof prev === "string" && (data.opportunities.some((o) => o.id === prev) || data.facts?.some((f) => f.talentId === prev)) ? prev : null;
    });
    if (meta && data.dataVersion !== meta.dataVersion) {
      getMeta().then(setMeta).catch(() => setMetaError("internal"));
    }
  });
  useEffect(() => {
    if (!queryKey) return;
    let alive = true;
    const timer = setTimeout(() => {
      getOpportunities(JSON.parse(queryKey) as Query)
        .then((data) => {
          if (!alive) return;
          received(data);
          setRunError(null);
          setAnswer({ key: queryKey, data });
        })
        .catch((e) => {
          if (!alive) return;
          setAnswer(null);
          setHoverId(null);
          setPinnedId(null);
          setOpenId(null);
          setRunError({ key: queryKey, code: e instanceof ApiError ? e.code : "internal" });
        });
    }, 150);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [queryKey, attempt]);
  const loading = queryKey !== null && answer?.key !== queryKey && runError?.key !== queryKey;
  const data = answer?.key === queryKey ? answer?.data ?? null : null;
  const list = useMemo(() => data?.opportunities ?? [], [data]);

  // The full-screen conversation shows every result.
  const expanded = focusMode || (chat.current?.expanded ?? false);
  const visible = useMemo(() => expanded ? list : list.slice(0, previewCount), [expanded, list]);
  const display = { expanded, all: focusMode, change: (value: boolean) => {
    chat.select({ expanded: value, page: 0 });
    if (!value) {
      setHoverId(null);
      if (list.slice(previewCount).some((o) => o.id === pinnedId)) {
        setPinnedId(null);
        chat.select({ pinned: null });
      }
      if (chat.comparing.some((id) => !list.slice(0, previewCount).some((o) => o.id === id))) chat.compare([]);
    }
  } };

  /* ---------- active Opportunity: hovered, else pinned, else the first ---------- */
  const listPanelRef = useRef<HTMLElement>(null);
  const openedFact = typeof openId === "string" ? data?.facts?.find((fact) => fact.talentId === openId) ?? null : null;
  const openedIndex = typeof openId === "string" ? list.findIndex((o) => o.id === openId)
    : openId?.firstIdea === query && !loading && list.length ? 0 : -1;
  const opened = openedIndex >= 0 ? list[openedIndex] : null;
  const prevOpp = openedIndex > 0 ? list[openedIndex - 1] : null;
  const nextOpp = openedIndex >= 0 && openedIndex < list.length - 1 ? list[openedIndex + 1] : null;
  const pinned = list.find((o) => o.id === pinnedId) ?? null;
  // While the detail is open, the Globe shows that Opportunity whatever the pointer hovers.
  const active = opened ?? list.find((o) => o.id === hoverId) ?? pinned ?? (view === "filtered" ? null : list[0] ?? null);
  const activeDivision = active && meta ? divisionIndexOf(meta, active.members[0].divisionId) : null;
  const pin = (id: string) => {
    chat.notify(null);
    const next = pinnedId === id ? null : id;
    setPinnedId(next);
    chat.select({ pinned: next });
  };

  /* ---------- detail and Pitch ---------- */
  const [pitches, setPitches] = useState<Record<string, PitchState>>({});
  const pitchInFlightRef = useRef<Set<string>>(new Set());
  const dataQueryKey = data ? JSON.stringify(data.query) : "";
  const pitchKey = useCallback(
    (id: string) => `${provider}|${id}|${data?.dataVersion}|${lang}|${dataQueryKey}`,
    [provider, data?.dataVersion, lang, dataQueryKey],
  );
  useEffect(() => {
    if (!aiOn || !provider || !opened || !data || !canPitch(opened)) return;
    const k = pitchKey(opened.id);
    if (pitches[k] || pitchInFlightRef.current.has(k)) return;
    pitchInFlightRef.current.add(k);
    getPitch(opened, data.query, data.dataVersion, lang)
      .then((pitch) => setPitches((p) => ({ ...p, [k]: { status: "ready", versions: [pitch], shown: 0, revising: false, reviseError: null } })))
      .catch((e) => setPitches((p) => ({ ...p, [k]: { status: "error", code: e instanceof ApiError ? e.code : "internal" } })))
      .finally(() => {
        pitchInFlightRef.current.delete(k);
      });
  }, [aiOn, provider, opened, data, pitchKey, lang, pitches]);
  // Revising the idea (ai.md): a new version from the one shown, added after the others.
  const revisePitch = (request: string, constraints: PitchConstraint[]) => {
    if (!opened || !data) return;
    const k = pitchKey(opened.id);
    const state = pitches[k];
    if (state?.status !== "ready" || state.revising) return;
    const update = (change: (s: Extract<PitchState, { status: "ready" }>) => PitchState) =>
      setPitches((p) => {
        const s = p[k];
        return s?.status === "ready" ? { ...p, [k]: change(s) } : p;
      });
    update((s) => ({ ...s, revising: true, reviseError: null }));
    getPitch(opened, data.query, data.dataVersion, lang, { idea: state.versions[state.shown].pitch, constraints, request })
      .then((pitch) => update((s) => ({ ...s, versions: [...s.versions, pitch], shown: s.versions.length, revising: false })))
      .catch((e) => update((s) => ({ ...s, revising: false, reviseError: e instanceof ApiError ? e.code : "internal" })));
  };
  const showPitchVersion = (index: number) => {
    if (!opened) return;
    const k = pitchKey(opened.id);
    setPitches((p) => {
      const s = p[k];
      return s?.status === "ready" ? { ...p, [k]: { ...s, reviseError: null, shown: Math.max(0, Math.min(index, s.versions.length - 1)) } } : p;
    });
  };
  const openDetail = useCallback(
    (id: string) => {
      // Only a new opening retries a failed Pitch. Clearing it in the effect would loop on errors.
      const key = pitchKey(id);
      setPitches((previous) => {
        if (previous[key]?.status !== "error") return previous;
        const next = { ...previous };
        delete next[key];
        return next;
      });
      setOpenId(id);
      setHoverId(null);
    },
    [pitchKey],
  );
  const closeDetail = useCallback(() => setOpenId(null), []);
  // A result past the first ones opens the list, so it is there when the detail closes.
  const { select } = chat;
  const stepTo = useCallback((index: number) => {
    if (index >= previewCount && !expanded) select({ expanded: true, page: 0 });
    openDetail(list[index].id);
  }, [expanded, list, openDetail, select]);
  // Keyboard navigation while detail is open: Escape closes on desktop, Left/Right step between Opportunities.
  useEffect(() => {
    if (!opened && !openedFact) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape" && isLg && !document.querySelector("[role=dialog]")) {
        setOpenId(null);
      } else if (e.key === "ArrowLeft" && prevOpp) {
        e.preventDefault();
        stepTo(openedIndex - 1);
      } else if (e.key === "ArrowRight" && nextOpp) {
        e.preventDefault();
        stepTo(openedIndex + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opened, openedFact, openedIndex, isLg, prevOpp, nextOpp, stepTo]);

  /* ---------- asking ---------- */
  const [season, setSeason] = useState<{ id: string; name: string } | null>(null);
  const [ask, setAsk] = useState<AskState>({ status: "idle", warnings: [] });
  const progress = ask.status === "busy" ? ask.progress
    : ask.status === "idle" && loading && query && ask.submitted === query && !query.unverified.length
      ? queryProgress(query) : null;
  const [checking, setChecking] = useState(false);
  const busy = checking || ask.status === "busy" || loading;
  const picked = chat.current?.picked ?? [];
  const page = expanded ? chat.current?.page ?? 0 : 0;
  const { compare } = chat;
  const closeComparison = useCallback(() => compare([]), [compare]);
  const comparison = chat.comparing.flatMap((id) => list.filter((o) => o.id === id));
  const [submittedText, setSubmittedText] = useState("");
  const message = ask.status === "busy" || loading ? submittedText : "";
  const history = data && !message ? chat.turns.slice(0, -1) : chat.turns;
  const replyCount = chat.current?.replies.length ?? 0;
  const pending = ask.status === "idle" && ask.refusedQuestion ? ask : null;
  const inline = pending?.refusedQuestion ?? (chat.notice === "chat.clarify" ? submittedText : null);
  const groupsToEdit = useMemo(() => {
    if (!inline || pending || pinned || !data || !meta || !names) return [];
    return replacementChoices(inline, data, meta).map(({ card, query }) =>
      ({ id: card.id, label: opportunityName(card, names), query }));
  }, [inline, pending, pinned, data, meta, names]);
  const clarificationRef = useRef<HTMLDivElement>(null);
  const activeTurn = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = listPanelRef.current;
    if (el && inline && clarificationRef.current) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const latest = activeTurn.current;
    if (el && latest && (answer || message)) {
      if (!message && replyCount) {
        el.scrollTop = el.scrollHeight;
        return;
      }
      const peek = latest.previousElementSibling ? Math.min(96, el.clientHeight / 5) : 0;
      el.scrollTop += latest.getBoundingClientRect().top - el.getBoundingClientRect().top - 20 - peek;
    }
  }, [answer, message, replyCount, inline]); // Keep manual scrolling and detail navigation independent.

  function setQuery(next: Query, question = "", options: {
    restore?: Turn; clarification?: Turn["clarification"]; note?: string; notApplied?: string[]; warnings?: AskWarning[]; expectedVersion?: number; idea?: boolean;
  } = {}) {
    questionId.current++;
    setChecking(false);
    showMap(false);
    setSubmittedText(question);
    chat.begin({ question, ...options });
    setAnswer(null);
    setRunError(null);
    setHoverId(null);
    setPinnedId(null);
    setOpenId(options.idea ? { firstIdea: next } : null);
    setAsk({ status: "idle", warnings: options.warnings ?? [], submitted: next });
    commitQuery(next);
    setAttempt((n) => n + 1);
  }

  function restore(turn: Turn, cardId?: string) {
    chat.setDraft("");
    setSeason(null);
    setQuery(turn.query, turn.question, { restore: turn });
    if (cardId) setOpenId(cardId);
  }

  const explore = () => {
    questionId.current++;
    setChecking(false);
    setAsk({ status: "idle", warnings: [] });
    setRunError(null);
    setOpenId(null);
    setPinnedId(null);
    setHoverId(null);
    setSeason(null);
    showMap(false);
    chat.clear();
    commitQuery(null);
    setAnswer(null);
    if (listPanelRef.current) listPanelRef.current.scrollTop = 0;
  };

  // Re-run the exact Query before using an ordinal or a chosen group.
  // Never apply "the second one" to a newly reordered list.
  async function verified(action: () => void) {
    if (!data || busy) return;
    const id = ++questionId.current;
    setChecking(true);
    try {
      const fresh = await getOpportunities(data.query);
      if (id !== questionId.current) return;
      if (!sameResults(snapshot(data), fresh)) {
        if (chat.current) restore(chat.current);
        return;
      }
      action();
    } catch (e) {
      if (id === questionId.current) setAsk({ status: "error", code: e instanceof ApiError ? e.code : "internal" });
    } finally {
      if (id === questionId.current) setChecking(false);
    }
  }

  function applySelection(next: Query | null, question: string, note?: string, clarification?: Turn["clarification"]) {
    if (!next) return chat.notify("chat.locked");
    void verified(() => setQuery(next, question, { note, clarification, expectedVersion: data?.dataVersion, idea: next.resultType === "ideas" }));
  }

  function chooseReply(next: Query, reply: string) {
    chat.setDraft("");
    setSeason(null);
    const reason = pending ? scopeReason(pending) : undefined;
    const clarification = reason && { prompt: t(`warnings.${reason}`), reply };
    const warnings = reason === "campaign_target" ? pending?.warnings.filter(w => w.code === "unknown_name") : [];
    setQuery(next, pending?.refusedQuestion, { idea: next.resultType === "ideas", clarification, warnings });
  }

  const submitQuestion = (text: string) => {
    if (busy) return;
    // While a group edit is pending, a typed ordinal must neither apply
    // the edit nor silently turn into a different card selection.
    if (groupsToEdit.length && data && meta && followUp(text, data, null, meta)?.kind === "choose") {
      chat.setDraft("");
      return;
    }
    chat.notify(null);
    setAsk({ status: "idle", warnings: [] });
    const reply = pending && meta && clarificationReply(pending, text, meta);
    if (reply) return chooseReply(reply, text);
    const campaign = pending && campaignReply(pending, text);
    addRecentQuestion(campaign || text);
    const roster = !campaign && data && previousRoster(text, chat.turns);
    if (roster) {
      setSeason(null);
      return setQuery(roster.query, text, { restore: { ...roster, question: text, replies: [] } });
    }
    const command = !campaign && data && meta && followUp(text, data, pinned, meta);
    if (command && data) {
      const clarify = () => {
        chat.setDraft("");
        setSubmittedText(text);
        chat.notify("chat.clarify");
      };
      const reply = (labels: string[]) => [...(chat.current?.replies ?? []), { text, labels }];
      if (command.kind === "clarify") return clarify();
      if (command.kind === "choose") {
        const index = command.index;
        const fact = index < factPageSize ? data.facts?.[page * factPageSize + index] : undefined;
        const card = list[index];
        if (!card && !fact) return clarify();
        return void verified(() => {
          chat.setDraft("");
          setOpenId(null);
          if (fact && names) chat.select({ picked: [fact.talentId], expanded: expanded || index >= previewCount,
            replies: reply([names.talent(fact.talentId)]) });
          if (card) {
            setPinnedId(card.id);
            chat.select({ pinned: card.id, expanded: expanded || index >= previewCount,
              replies: reply(names ? [opportunityName(card, names)] : []) });
          }
        });
      }
      if (command.kind === "compare") {
        if (view === "filtered") return clarify();
        return void verified(() => {
          chat.select({ expanded: expanded || command.indices.some((i) => i >= previewCount),
            replies: reply(names ? command.indices.map((i) => opportunityName(list[i], names)) : []) });
          chat.compare(command.indices.map((i) => list[i].id));
          chat.setDraft("");
        });
      }
      if (command.kind === "replace") {
        return applySelection(replaceMember(data, command.card, command.id, command), text);
      }
      const ids = pinned ? displayedMembers(pinned).map((m) => m.id) : picked;
      if (!ids.length || (command.count && ids.length !== command.count)) return clarify();
      return applySelection(selectedQuery(data, ids, command.kind), text);
    }
    const id = ++questionId.current;
    setOpenId(null);
    setSubmittedText(text);
    setAsk({ status: "busy", progress: searchProgress(text, query) });
    interpret(campaign || text, lang, campaign ? undefined : query ?? undefined)
      .then((r) => {
        if (id !== questionId.current) return;
        if (isRefusal(r)) {
          chat.setDraft("");
          setAsk({ status: "idle", warnings: r.warnings, nearest: r.nearest, refusedQuestion: campaign || text, submitted: r.query });
          return;
        }
        const project = r.query.anchorType === "project" && meta?.projects.find((p) => p.id === r.query.anchorId);
        const name = project && seasonName(text, project.title);
        setSeason(project && name ? { id: project.id, name } : null);
        if (campaign && pending?.submitted && r.query.intent === "rank" && r.query.resultType === "people") {
          if (!r.query.platforms.length && !r.query.audienceSegmentIds.length && r.query.anchorType !== "segment") {
            chat.setDraft(text);
            setAsk(pending);
            return;
          }
          const reason = scopeReason(pending)!;
          const warnings = r.warnings.slice();
          for (const w of pending.warnings) {
            if (w.code === "unknown_name" && !warnings.some(other => other.params.name === w.params.name)) warnings.push(w);
          }
          return setQuery({ ...r.query, projectType: "brand_campaign", budget: r.query.budget ?? pending.submitted.budget },
            pending.refusedQuestion, { warnings, notApplied: r.notApplied, clarification: { prompt: t(`warnings.${reason}`), reply: text } });
        }
        setQuery(r.query, text, { warnings: r.warnings, notApplied: r.notApplied, idea: r.query.resultType === "ideas" });
      })
      .catch((e) => {
        if (id === questionId.current) setAsk({ status: "error", code: e instanceof ApiError ? e.code : "internal" });
      });
  };

  /* ---------- filters ---------- */
  const [filtersOpen, setFiltersOpen] = useState<boolean | null>(null);
  const closeFilters = useCallback(() => setFiltersOpen(false), [setFiltersOpen]);
  const chips = query && meta && names ? chipsFor(query, meta, names, t) : [];
  const queryDescribed = query && meta && names ? describeQuery(query, names, meta, t) : null;
  const visibleChips = chips.filter((c) => c.field !== "anchor" && !queryDescribed?.covered.has(c.field));
  const panelCount = chips.filter((c) => PANEL_FIELDS.includes(c.field)).length;
  const update = (patch: Partial<Query>) => setQuery({ ...(query ?? defaultQuery()), ...patch });

  const anchorItems = useMemo<SelectItem[]>(() => {
    if (!meta || !names) return [];
    const local = (r: { nameRo: string; nameEn: string }) => (lang === "ro" ? r.nameRo : r.nameEn);
    return [
      ...meta.talents.map((x) => ({ value: `talent:${x.id}`, label: x.name, detail: names.enumLabel("talentType", x.type), group: t("ask.groupTalent") })),
      ...meta.projects.map((x) => ({ value: `project:${x.id}`, label: x.title, detail: names.enumLabel("projectType", x.type), group: t("ask.groupProject") })),
      ...meta.brands.map((x) => ({ value: `brand:${x.id}`, label: x.name, group: t("ask.groupBrand") })),
      ...meta.genres.map((x) => ({ value: `genre:${x.id}`, label: local(x), group: t("ask.groupGenre") })),
      ...meta.audienceSegments.map((x) => ({ value: `segment:${x.id}`, label: local(x), group: t("ask.groupSegment") })),
    ];
  }, [meta, names, lang, t]);

  const removeField = (field: ChipField) => {
    if (!query) return;
    if (field === "intent" && query.projectFacts) return explore();
    const next = resetField(query, field);
    if (field === "anchor" && meta && names && !chipsFor(next, meta, names, t).length) return explore();
    setQuery(next);
    setOpenId(null);
    setPinnedId(null);
    setHoverId(null);
    if (field === "anchor") setSeason(null);
  };

  const setAnchor = (value: string) => {
    setSeason(null);
    setHoverId(null);
    const base = query && !query.projectFacts ? query : defaultQuery();
    const [type, id] = value.split(/:(.*)/) as [AnchorType, string];
    const d = defaultQuery(type, id);
    const excludeTalentIds = type === "talent" && id ? base.excludeTalentIds.filter((x) => x !== id) : base.excludeTalentIds;
    setQuery({ ...base, pairHistory: type === "talent" || type === "project" ? base.pairHistory : undefined, intent: "rank", simultaneous: false, nonMusic: undefined, ideaConstraints: undefined, additionalTalentIds: [], roleSlots: [], positions: [], groupConditions: [], anchorType: type, anchorId: id, resultType: d.resultType, goal: d.goal, excludeTalentIds });
    setPinnedId(null);
    setOpenId(null);
  };

  const resultValue = !query ? "explore" : query.resultType === "ideas" ? `idea${query.groupSize}` : query.resultType === "groups" ? `g${query.groupSize}` : query.resultType;
  const groupsAllowed = !query?.anchorType || query.anchorType === "talent" || query.anchorType === "project";

  const pairPlaces = query?.anchorType === "talent" ? 1 : 2;
  const needsThree = !!query && (query.groupConditions.some((rule) => rule.count > pairPlaces) ||
    query.positions.length > pairPlaces || query.roleSlots.length > pairPlaces);
  const resultOptions = [
    { value: "explore", label: t("globe.explore") },
    { value: "people", label: t("ask.resultPeople") },
    { value: "g2", label: t("ask.resultGroup", { n: 2 }), disabled: !groupsAllowed || needsThree },
    { value: "g3", label: t("ask.resultGroup", { n: 3 }), disabled: !groupsAllowed },
  ];
  const changeResult = (v: string) => {
    if (v === "explore") return explore();
    setOpenId(null);
    setPinnedId(null);
    const goal = query?.resultType === "projects" ? "balanced" : query?.goal ?? "balanced";
    const simultaneous = query?.anchorType === "project" && query.simultaneous;
    const clearBrief = { nonMusic: undefined, ideaConstraints: undefined };
    if (v === "projects") update({ ...clearBrief, resultType: v, goal: "similar_audience", groupSize: 2, roleSlots: [], positions: [], groupConditions: [], differentDivisions: false });
    else if (v === "people") update({ ...clearBrief, pairHistory: query?.anchorType ? query.pairHistory : undefined, resultType: v, simultaneous, additionalTalentIds: [], goal, groupSize: 2, roleSlots: [], positions: [], groupConditions: [], differentDivisions: false });
    else {
      const groupSize = v === "g3" || v === "idea3" ? 3 : 2;
      const keep = v.startsWith("idea") && query?.additionalTalentIds.length === groupSize - 1;
      update({ ...(!keep && clearBrief), intent: "rank", simultaneous, additionalTalentIds: keep ? query.additionalTalentIds : [], resultType: v.startsWith("idea") ? "ideas" : "groups", goal, groupSize });
    }
  };

  /* ---------- answer line ---------- */
  const hiddenTotal = data ? data.hidden.unavailable + data.hidden.exclusivity + data.hidden.restriction : 0;
  const hiddenReasons =
    data && names
      ? names.list(
          (["unavailable", "exclusivity", "restriction"] as const)
            .filter((k) => data.hidden[k] > 0)
            .map((k) => t(`results.hiddenReason.${k}`)),
        )
      : "";
  const anchorName = data && meta && names
    ? names.list([anchorLabel(data.query, meta, names), ...data.query.additionalTalentIds.map(names.talent)]) : "";
  const anchor = data?.anchor;
  const fixedConcept = data?.query.resultType === "ideas" && data.query.additionalTalentIds.length > 0;
  const placementGroup = data && data.query.additionalTalentIds.length > 0;
  // The Globe should not single out one member of a fixed group. Keep the
  // answer stable on hover so the Project markers animate only once.
  const globeAnswer = useMemo(() => !data ? null : placementGroup
    ? { opportunities: visible } : { ...data, opportunities: visible }, [placementGroup, visible, data]);
  const request = data?.query.projectFacts;
  const subjects = request && names ? request.kind === "recording" ? names.title(request.projectId).short : names.list([names.talent(request.talentId),
    ...(request.withTalentId ? [names.talent(request.withTalentId)] : [])]) : "";
  const title = request ? subjects : data?.anchor
    ? season?.id === data.anchor.id ? t("globe.season", { name: season.name }) : anchorName
    : data?.query.resultType === "people" ? t("ask.resultPeople")
    : data ? t("globe.groups", { n: data.query.groupSize }) : "";
  const missingCampaign = data?.warnings.includes("campaign_history_unavailable");
  const paused = !!data && (data.query.unverified.length > 0 || !!missingCampaign);
  const described = data && meta && names ? describeQuery(data.query, names, meta, t) : null;
  const answerLine = data
    ? missingCampaign && !data.query.unverified.length ? t("history.paused")
    : described?.text ?? ""
    : "";
  const resultCount = data?.projectFacts?.recording ? 1 : data?.projectFacts ? data.projectFacts.credits.length : data?.facts ? data.facts.length : list.length;
  const notApplied = chat.current?.notApplied ?? [];
  const anchorPreview = names && anchor && !placementGroup && anchor.id === query?.anchorId &&
    (anchor.type === "talent" || anchor.type === "project") ? (
      <AnchorPreview key={`${anchor.id}:${data.dataVersion}`} type={anchor.type} id={anchor.id}
        name={anchor.name} names={names} t={t} desktop={isLg} showName={isLg || !answerLine.endsWith(anchor.name)} />
    ) : null;

  const exploring = restored && !queryKey;
  const fullChat = useFullChat(focusMode, restored && isLg);
  const besideOpacity = useTransform(fullChat, [0, 1], [1, 0]);
  const switchLayout = () => {
    // Back beside the Globe, the results shown full screen stay open.
    if (focusChat && data) chat.select({ expanded: true });
    setFocusChat(!focusChat);
  };
  const visibleFacts = useMemo(() => {
    if (!data?.facts) return [];
    return expanded ? data.facts.slice(page * factPageSize, (page + 1) * factPageSize) : data.facts.slice(0, previewCount);
  }, [data, expanded, page]);
  const focus = useMemo(
    () => globeFocus({ meta, query, data, answerKey: answer?.key ?? null, busy, visibleFacts, visibleOpportunities: visible }),
    [meta, query, data, answer?.key, busy, visibleFacts, visible],
  );
  const filtersQuery = useMemo(() => query ?? defaultQuery(), [query]);

  /* ---------- render ---------- */
  const center =
    query || meta ? (
      <>
        <Select
          className="flex-1 lg:flex-initial lg:w-72"
          triggerClassName={`lg:max-xl:[&>span:first-child]:sr-only ${query?.anchorType ? "max-md:[&>span:first-child]:sr-only" : ""}`}
          label={t("ask.anchor")}
          placeholder={t("ask.anchorNone")}
          searchPlaceholder={t(isLg ? (meta?.brands.length ? "ask.anchorSearch" : "ask.anchorSearchNoBrand") : "ask.anchorSearchShort")}
          clearLabel={t("ask.anchorClear")}
          emptyLabel={t("ask.anchorEmpty")}
          items={anchorItems}
          value={query?.anchorType ? `${query.anchorType}:${query.anchorId}` : null}
          onChange={setAnchor}
          onClear={() => removeField("anchor")}
        />
        {query?.projectFacts ? <Button variant="secondary" size="sm" onClick={explore}>{t("globe.explore")}</Button>
          : query?.anchorType === "talent" ? (
          <Select
            className="max-md:order-last max-md:w-full md:w-48 md:[&>div:last-child]:max-w-full"
            label={t("filters.resultType")} placeholder={t("filters.resultType")}
            searchPlaceholder={t("ask.searchResults")} emptyLabel={t("ask.anchorEmpty")} clearLabel={t("results.clearAll")}
            items={[...resultOptions.filter((option) => !option.disabled), { value: "projects", label: t("enum.resultType.projects") },
              ...(needsThree || query.additionalTalentIds.length === 2 ? [] : [{ value: "idea2", label: t("ask.ideas", { n: 2 }) }]),
              ...(query.additionalTalentIds.length === 1 ? [] : [{ value: "idea3", label: t("ask.ideas", { n: 3 }) }])]}
            value={resultValue} onChange={changeResult}
          />
        ) : (
          <SegmentedControl
            label={t("filters.resultType")}
            className="max-md:order-last max-md:w-full max-md:[&_button]:flex-1 max-md:[&_button]:px-1 md:max-xl:[&_button]:px-2"
            value={resultValue} onChange={changeResult} options={resultOptions}
          />
        )}
        <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} className="h-11 lg:h-9" disabled={!meta}>
          <SlidersHorizontal aria-hidden className="size-3.5" />
          {t("ask.filters")}
          {panelCount > 0 && <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-text px-1.5 text-text-on-light">{panelCount}</span>}
        </Button>
      </>
    ) : null;

  function editQuestion() {
    chat.setDraft(inline ?? "");
    chat.notify(null);
    setAsk({ status: "idle", warnings: [] });
    document.getElementById("composer")?.focus();
  }
  const hasAskStatus = ask.status === "error" || (ask.status === "idle" && ask.warnings.length > 0);
  const askStatus = hasAskStatus ? (
    <AskStatus
      ask={ask}
      meta={meta}
      names={names}
      t={t}
      onChooseNearest={chooseReply}
      onReply={submitQuestion}
      edit={editQuestion}
    />
  ) : null;

  const resume = exploring && !query && savedQuery && (
    <Button size="sm" onClick={() => {
      const last = readConversation().at(-1);
      if (last && sameQuery(last.query, savedQuery)) restore(last);
      else setQuery(savedQuery);
    }}><History aria-hidden className="size-4" />{t("globe.resume")}</Button>
  );

  const listContent = (
    <>
      {metaError && <Notice kind="error">{t(`errors.${metaError}` as MessageKey)}</Notice>}

      {runError && runError.key === queryKey && (
        <div className="grid gap-3">
          <Notice kind="error">{t(`errors.${runError.code}` as MessageKey)}</Notice>
          <Button onClick={() => { setRunError(null); setAttempt((n) => n + 1); }}>{t("results.retry")}</Button>
        </div>
      )}

      {!data && loading && (
        <div className="flex flex-col gap-3" aria-hidden>
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="mb-4 h-4 w-1/3" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {data && meta && names && (
        <div className={`transition-opacity duration-200 ${loading ? "opacity-50" : ""}`}>
          <div className="answer-text">
          <h1 className="text-xl font-semibold text-balance">
            {answerLine}
          </h1>
          {!paused && (
            <p className="mt-2 text-xs text-text-subtle">
              {resultCount > 0 && t(resultCount === 1 ? "chat.summaryOne" : "chat.summary", { n: countOf(resultCount, names) }) + " · "}{t("answer.partial")}
            </p>
          )}
          {!isLg && anchorPreview}
          {notApplied.length > 0 && (
            <p className="mt-1 text-xs text-text-muted">{t("answer.notApplied", { text: names.list(notApplied) })}</p>
          )}
          {data.query.intent === "rank" && data.query.resultType !== "projects" && !paused && view === "filtered" && (
            <p className="mt-1 text-xs text-text-muted">{t("history.limited")}</p>
          )}
          {data.query.connectionPreference !== "auto" && list.length > 0 && (
            <p className="mt-1 text-xs text-text-muted">
              {t(`preference.${data.query.connectionPreference}`)} · {list.some((o) =>
                o.reasons.some((r) => r.component === "connection" && r.applicable))
                ? t(`preference.help.${data.query.connectionPreference}`) : t("preference.noTeam")}
            </p>
          )}
          {data.query.resultType === "ideas" && data.query.projectType && !loading && !data.query.unverified.length && (
            <Button className="mt-2" size="sm" onClick={() => removeField("projectType")}>{t("formats.reset")}</Button>
          )}
          {data.ideaFormats && !loading && <IdeaFormats formats={data.ideaFormats} t={t} names={names}
            choose={(projectType) => {
              setOpenId(null);
              setPinnedId(null);
              setHoverId(null);
              update({ projectType });
            }} />}
          {data.capacity && <CapacityNote report={data.capacity} query={data.query} empty={!list.length} t={t} names={names} />}
          {hiddenTotal > 0 && (
            <p className="mt-1 text-xs text-text-muted">{t(data.query.resultType === "projects" ? "results.hiddenProjects" : hiddenTotal === 1 ? "results.hiddenOne" : "results.hidden", { n: hiddenTotal, reasons: hiddenReasons })}</p>
          )}
          {!paused && list.length > 0 && data.query.periodStart && data.query.periodEnd && data.availabilityKnown === false && (
            <p className="mt-1 text-xs text-text-muted">{t("answer.noAvailability")}</p>
          )}
          {!paused && list.length > 0 && data.query.budget != null && list.some((o) => o.members.some((m) => m.fee == null)) && (
            <p className="mt-1 text-xs text-text-muted">{t("answer.noFees")}</p>
          )}

          {visibleChips.length > 0 && !paused && (
            <div className="mt-3">
              <FilterChipRow
                t={t}
                totalCount={Math.max(visibleChips.length, panelCount)}
                onMore={() => setFiltersOpen(true)}
                items={visibleChips.map((c) => ({
                  key: c.field,
                  label: c.label,
                  chip: (
                    <FilterChip
                      label={c.label}
                      value={c.value}
                      removeLabel={t("filters.remove", { label: c.label })}
                      onRemove={c.removable ? () => removeField(c.field) : undefined}
                    />
                  ),
                }))}
                end={
                  (resultCount > 0 || !!data.positionIssue) && visibleChips.filter((c) => c.removable).length >= 2 && (
                    <button
                      type="button"
                      onClick={explore}
                      className="min-h-11 shrink-0 rounded-full px-3 text-xs whitespace-nowrap text-text-muted hover:bg-raised hover:text-text lg:min-h-7"
                    >
                      {t("results.clearAll")}
                    </button>
                  )
                }
              />
            </div>
          )}

          {data.warnings.includes("anchor_unavailable") && (
            <div className="mt-4">
              <Notice kind="info">{data.query.additionalTalentIds.length ? t("warnings.groupUnavailable") : t("warnings.anchor_unavailable", { name: data.anchor?.name ?? "" })}</Notice>
            </div>
          )}

          </div>

          {data.query.unverified.length > 0 || missingCampaign ? (
            <div className="answer-text mt-4 grid gap-3">
              {missingCampaign && <Notice kind="info">{t("history.noCoverage")}</Notice>}
              {data.query.unverified.map((text, i) => <Notice key={i} kind="info">
                {/nibiru/i.test(text) && /campa/i.test(text) && <p>{t("history.missingCampaign")}</p>}
                {t("history.unverified", { text })}
              </Notice>)}
              <div><ReplyOption choose={() => setFiltersOpen(true)}>{t("ask.filters")}</ReplyOption></div>
            </div>
          ) : data.projectFacts && request ? (
            <ProjectFactList key={answer?.key} result={data.projectFacts} request={request} names={names} t={t} all={focusMode} />
          ) : data.facts ? (
            <FactList key={answer?.key} display={display} selection={{ picked, page,
              show: (page) => chat.select({ page }), toggle: (id) => chat.select({
                picked: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id],
              }) }} open={isLg ? openDetail : undefined} openId={openedFact?.talentId} rows={data.facts} names={names} meta={meta} t={t} />
          ) : data.positionIssue ? (
            <PositionShortage query={data.query} issue={data.positionIssue} labels={{ meta, names, t }}
              edit={() => setFiltersOpen(true)} />
          ) : !list.length && data.capacity?.kind === "project" && data.capacity.blocked ? (
            <EmptyState text={t(data.capacity.openings.length ? "capacity.blocked" : "capacity.unconfirmed")}
              action={<Button onClick={() => removeField("simultaneous")}>{t("capacity.explore")}</Button>} />
          ) : list.length === 0 ? (
            <EmptyState
              text={t(fixedConcept ? "formats.empty" : data.query.resultType === "projects" ? "results.emptyProjects" : "results.empty")}
              action={<Button onClick={() => {
                if (query) setQuery(fillQueryDefaults({ anchorType: query.anchorType, anchorId: query.anchorId, resultType: query.resultType, additionalTalentIds: query.additionalTalentIds, groupSize: query.groupSize }));
              }}>{t("results.clearFilters")}</Button>}
            />
          ) : (
            <RankedCards key={answer?.key} data={data} labels={{ meta, names, t }} display={display} open={openDetail}
              current={{ active: active?.id, pinned: pinnedId, hover: setHoverId, actions: (o) =>
                <CardActions o={o} t={t} selected={pinnedId === o.id} comparing={chat.comparing}
                  canCompare={view !== "filtered" && list.length > 1} disabled={busy}
                  select={() => pin(o.id)} compare={chat.compare} /> }} />
          )}
        </div>
      )}
    </>
  );

  const steps = openedIndex >= 0 ? { index: openedIndex, total: list.length, go: (step: -1 | 1) => {
    if (step < 0 ? prevOpp : nextOpp) stepTo(openedIndex + step);
  } } : undefined;
  const detailTitle = opened && data && meta && names &&
    <CardDetailTitle o={opened} text={answerText(list, data.query, { meta, names, t }).cards[openedIndex]} answer={data} meta={meta} t={t} names={names} />;
  const detail = opened && data && meta && names &&
    <CardDetail fixedConcept={fixedConcept} key={pitchKey(opened.id)} o={opened} positions={data.query.positions} rules={data.query.groupConditions} showScore={view !== "filtered"} meta={meta} aiOn={aiOn} pitch={pitches[pitchKey(opened.id)]} t={t} names={names} onRevise={revisePitch} onShowVersion={showPitchVersion} />;
  // From 1024 px: over the list beside the Globe, beside the list full screen.
  const paneOpen = isLg && (!!detail || !!openedFact);
  const covered = paneOpen && !focusMode;
  const columns = focusMode && !paneOpen ? 2 : 1;
  const context = data && names && (pinned || picked.length) ? (
    <SelectionActions key={pinned?.id ?? picked.join("+")} data={{ ...data, opportunities: visible }} selected={pinned} picked={picked}
      t={t} names={names} busy={busy} change={applySelection} clear={() => {
        setPinnedId(null);
        setOpenId(null);
        chat.select({ pinned: null, picked: [] });
      }} />
  ) : null;
  const status = inline ? null : chat.notice ? <Notice kind="info">{t(chat.notice)}</Notice> : askStatus;

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden"
      style={{ "--active-division": activeDivision === null ? "transparent" : divisionVar(activeDivision), transition: "--active-division .7s" } as CSSProperties}
    >
      <Backdrop divisionIndex={activeDivision} globe={mapOpen || isLg} />
      <Header
        current="ask"
        compact
        center={center}
        t={t}
        lang={lang}
        onLang={setLang}
        aiOn={aiOn}
        onAi={(enabled) => {
          if (!enabled && ask.status === "busy") {
            questionId.current++;
            setAsk({ status: "idle", warnings: [] });
          }
          setAiOn(enabled);
        }}
        pendingCount={meta?.pendingProposalCount ?? 0}
      />

      <main className="relative min-h-0 flex-1 lg:fixed lg:inset-x-0 lg:top-14 lg:bottom-0 lg:[--thread:clamp(420px,40vw,640px)]">
        {(isLg || mapOpen) && meta && names && (
          <section aria-label={t("globe.label")} className="absolute inset-x-0 top-14 bottom-0 lg:top-0 lg:left-(--thread)">
            <Globe
              meta={meta}
              names={names}
              t={t}
              title={title}
              caption={placementGroup ? t("ask.resultGroup", { n: data.query.additionalTalentIds.length + 1 }) : undefined}
              anchorPreview={anchorPreview}
              hero={exploring}
              decorative={false}
              background={focusMode}
              recede={fullChat}
              turning={focus.turning}
              glow={focus.glow}
              named={focus.named}
              dive={focus.dive}
              dock={false}
              answer={globeAnswer}
              detail={!!opened}
              activeId={active?.id ?? null}
              pinned={pinned?.id ?? null}
              onHover={(id) => !opened && setHoverId(id)}
              onPin={(id) => opened ? openDetail(id) : pin(id)}
              onOpen={openDetail}
              onSelect={setAnchor}
            />
            {exploring && <motion.p aria-hidden={focusMode} style={{ opacity: besideOpacity }} className="pointer-events-none absolute inset-x-0 bottom-5 hidden text-center text-xs text-text-muted tabular lg:block">
              {t("chat.counts", { people: meta.talents.length, projects: meta.projects.length })}
            </motion.p>}
          </section>
        )}
        <motion.section aria-label={t("chat.thread")} style={{ "--full-chat": fullChat } as MotionStyle}
          className={`absolute inset-0 flex flex-col lg:chat-column lg:inset-y-2 lg:rounded-composer lg:border lg:border-line ${
            mapOpen && !isLg ? "pointer-events-none" : "bg-glass"
          }`}>
          <div className="pointer-events-auto flex min-h-12 shrink-0 items-center gap-1 border-b border-line px-3 md:gap-2 md:px-6 lg:min-h-11">
            <MessageSquare aria-hidden className="size-4 text-text-subtle" />
            <h2 className="flex-1 truncate text-base font-medium">{t(mapOpen && !isLg ? "globe.label" : "chat.thread")}</h2>
            {!!history.length && !covered && (!mapOpen || isLg) &&
              <Button variant="ghost" size="sm" title={t("chat.previous")} aria-label={t("chat.previous")}
                onClick={() => listPanelRef.current?.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" })}>
                <History className="size-4" aria-hidden />{history.length}
              </Button>}
            <Button className="lg:hidden" size="sm" variant="ghost" onClick={() => showMap(!mapOpen)} disabled={!meta}>
              <Globe2 className="size-4" aria-hidden />
              <span className={query || busy || chat.draft || mapOpen ? "sr-only" : ""}>{t(mapOpen ? "chat.thread" : "globe.browse")}</span>
            </Button>
            <Button
              className="max-lg:hidden"
              size="sm"
              variant="ghost"
              aria-pressed={focusChat}
              aria-label={t(focusChat ? "layout.split" : "layout.focus")}
              title={t(focusChat ? "layout.split" : "layout.focus")}
              onClick={switchLayout}
            >
              {focusChat ? <Columns2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
            </Button>
            {(query || busy || chat.draft || chat.turns.length > 0) &&
              <Button variant="ghost" size="sm" aria-label={t("chat.new")} title={t("chat.new")} onClick={explore}>
                <Plus className="size-4" aria-hidden /><span className="hidden md:inline">{t("chat.new")}</span>
              </Button>}
          </div>
          <div className={`relative min-h-0 flex-1 overflow-hidden ${mapOpen && !isLg ? "hidden" : ""}`}>
            <CardFlow scroller={listPanelRef} layout={`${focusMode}${columns}`} anchorId={opened?.id ?? openedFact?.talentId} instant={!!reduce}>
              <section ref={listPanelRef} aria-label={t("results.label")} aria-busy={loading} inert={covered} data-columns={columns}
                className={`scrollbar-quiet absolute inset-y-0 left-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain lg:w-[calc(var(--column)-2px)] lg:data-[columns="2"]:w-[calc(2*var(--column)-2px)] lg:[scrollbar-gutter:stable]`}>
                <div className="flex min-h-full flex-col p-4 md:px-6 md:pt-3 md:pb-6">
                  {names && meta && <PriorTurns turns={history} t={t} meta={meta} names={names} restore={restore} expand={chat.expand} />}
                  <div ref={activeTurn}>
                    {!!message && <div className="mb-5"><Question text={message} /></div>}
                    {!message && data && chat.current &&
                      <TurnHeading turn={chat.current} />}
                    {ask.status !== "busy" && listContent}
                    {!message && data && names && chat.current &&
                      <Replies turn={chat.current} t={t} names={names} />}
                  </div>
                  {inline && !message && <div ref={clarificationRef}>
                    {pending ? askStatus : <Clarification question={inline} t={t} edit={editQuestion}>
                      {groupsToEdit.length ? <GroupChoices key={inline} choices={groupsToEdit} expanded={expanded} t={t}
                        choose={(next, reply) => applySelection(next, inline, undefined, { prompt: t("chat.changeGroup"), reply })} />
                        : <p className="text-base">{t("chat.clarify")}</p>}
                    </Clarification>}
                  </div>}
                  {exploring && !message && !inline && <Welcome t={t} aiOn={aiOn} resume={resume} meta={meta} filters={() => setFiltersOpen(true)}
                    fill={(text) => { chat.setDraft(text); document.getElementById("composer")?.focus(); }} />}
                </div>
              </section>
            </CardFlow>
            <AnimatePresence>
              {paneOpen && names && (
                <DetailPane key="detail" progress={fullChat} beside={focusMode} steps={steps} onClose={closeDetail} t={t}
                  label={t("ask.aboutAnchor", { name: opened ? opportunityName(opened, names) : names.talent(openedFact!.talentId) })}>
                  {detailTitle ? <>{detailTitle}<div className="mt-6">{detail}</div></> : openedFact && <>
                    <h2 className="mb-4 text-xl font-semibold">{names.talent(openedFact.talentId)}</h2>
                    <FactDetail fact={openedFact} names={names} t={t} />
                  </>}
                </DetailPane>
              )}
            </AnimatePresence>
          </div>
          {restored && (!mapOpen || isLg) && (aiOn || context || chat.notice) &&
            <div className="relative z-10 shrink-0 border-t border-line p-3 md:p-4">
              <div className="mx-auto max-w-[45rem]">
              {aiOn ? <>
                {!busy && !inline && !status && chat.comparing.length === 1 &&
                  <p className="mb-2 px-1 text-xs text-text-muted">{t("chat.comparing")}</p>}
                {!context && !busy && !inline && !status && !chat.comparing.length && (list.length > 1 || !!data?.facts?.length) &&
                  <p className="mb-2 px-1 text-xs text-text-subtle">{t(data?.facts ? "chat.factHint" : "chat.hint")}</p>}
                <Composer t={t} replying={!!inline} busy={busy} active={!!data || !!message} text={message ? "" : chat.draft} change={chat.setDraft} progressKind={progress}
                  recent={recentQuestions} onSubmit={submitQuestion} context={message || inline ? null : context} status={status} />
              </> : <>{chat.notice && status}{context}</>}
              </div>
            </div>}
        </motion.section>
      </main>
      {comparison.length === 2 && names && <Comparison cards={comparison} close={closeComparison} names={names} t={t} />}

      {!isLg && detail && (
        <Panel open onClose={closeDetail} closeLabel={t("card.close")} lit
          title={<>
            {steps && steps.total > 1 && <div className="mb-3"><DetailSteps {...steps} t={t} /></div>}
            {detailTitle}
          </>}>
          {detail}
        </Panel>
      )}

      {meta && names && filtersOpen !== null && (
        <FiltersPanel
          open={filtersOpen}
          onClose={closeFilters}
          query={filtersQuery}
          onApply={(next) => {
            if (query || chipsFor(next, meta, names, t).length) {
              setQuery(next);
              setOpenId(null);
              setPinnedId(null);
            }
          }}
          meta={meta}
          t={t}
          names={names}
        />
      )}
    </div>
  );
}
