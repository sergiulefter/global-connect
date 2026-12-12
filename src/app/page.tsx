"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Backdrop } from "@/components/Backdrop";
import { Button } from "@/components/Button";
import { CardDetail, CardDetailTitle, type PitchState } from "@/components/CardDetail";
import { Composer } from "@/components/Composer";
import { Disc } from "@/components/Disc";
import { divisionVar } from "@/components/division";
import { EmptyState } from "@/components/EmptyState";
import { FilterChip, FilterChipRow } from "@/components/FilterChip";
import { FiltersPanel } from "@/components/FiltersPanel";
import { Header } from "@/components/Header";
import { Notice } from "@/components/Notice";
import { FirstCard, OpportunityRow, divisionIndexOf } from "@/components/OpportunityCard";
import { Panel } from "@/components/Panel";
import { chipsFor, resetField, type ChipField } from "@/components/query-chips";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Select, type SelectItem } from "@/components/Select";
import { Skeleton } from "@/components/Skeleton";
import { Switch } from "@/components/Switch";
import type { MessageKey } from "@/i18n/messages";
import { makeNames } from "@/i18n/sentences";
import { defaultQuery, type Answer, type Meta } from "@/shared/api";
import { anchorTypeSchema, goalSchema, type AnchorType, type Query } from "@/shared/query";
import { ApiError, getMeta, getOpportunities, getPitch, interpret } from "./api-client";
import { useApp } from "./providers";

const PANEL_FIELDS: ChipField[] = [
  "period",
  "collaboration",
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
  "excludeTalentIds",
];

const LG = "(min-width: 1024px)";
const subscribeLg = (cb: () => void) => {
  const m = window.matchMedia(LG);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const SPRING = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 } as const;

type AskState = { status: "idle"; unknownNames: string[] } | { status: "busy" } | { status: "error"; code: string };

export default function AskPage() {
  const { t, lang, setLang, aiOn, setAiOn, query, setQuery, restored, recentQuestions, addRecentQuestion } = useApp();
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
      setQuery(defaultQuery(type as AnchorType, id));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [restored, setQuery]);

  // First visit with the AI Switch off: the default Query (no Anchor, pairs).
  const effective: Query | null = query ?? (restored && !aiOn ? defaultQuery() : null);
  const queryKey = effective ? JSON.stringify(effective) : null;

  const [answer, setAnswer] = useState<{ key: string; data: Answer } | null>(null);
  const [runError, setRunError] = useState<{ key: string; code: string } | null>(null);
  useEffect(() => {
    if (!queryKey) return;
    let alive = true;
    const timer = setTimeout(() => {
      getOpportunities(JSON.parse(queryKey) as Query)
        .then((data) => alive && setAnswer({ key: queryKey, data }))
        .catch((e) => alive && setRunError({ key: queryKey, code: e instanceof ApiError ? e.code : "internal" }));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [queryKey]);
  const loading = queryKey !== null && answer?.key !== queryKey && runError?.key !== queryKey;
  const data = queryKey ? answer?.data ?? null : null;
  const list = useMemo(() => data?.opportunities ?? [], [data]);

  /* ---------- active Opportunity: hovered, else pinned, else the first ---------- */
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const listPanelRef = useRef<HTMLElement>(null);
  const savedScrollRef = useRef(0);
  const openedIndex = openId ? list.findIndex((o) => o.id === openId) : -1;
  const opened = openedIndex >= 0 ? list[openedIndex] : null;
  const prevOpp = openedIndex > 0 ? list[openedIndex - 1] : null;
  const nextOpp = openedIndex >= 0 && openedIndex < list.length - 1 ? list[openedIndex + 1] : null;
  const pinned = list.find((o) => o.id === pinnedId) ?? null;
  // While the detail is open, the Disc shows that Opportunity whatever the pointer hovers.
  const active = opened ?? list.find((o) => o.id === hoverId) ?? pinned ?? list[0] ?? null;
  const turnTo = opened ?? pinned ?? list[0] ?? null;
  const activeDivision = active && meta ? divisionIndexOf(meta, active.members[0].divisionId) : null;
  const pin = useCallback((id: string) => setPinnedId((p) => (p === id ? null : id)), []);

  /* ---------- detail and Pitch ---------- */
  const [pitches, setPitches] = useState<Record<string, PitchState>>({});
  const pitchInFlightRef = useRef<Set<string>>(new Set());
  const dataQueryKey = data ? JSON.stringify(data.query) : "";
  const pitchKey = (id: string) => `${id}|${data?.dataVersion}|${lang}|${dataQueryKey}`;
  useEffect(() => {
    if (!aiOn || !opened || !data) return;
    const k = `${opened.id}|${data.dataVersion}|${lang}|${dataQueryKey}`;
    if (pitches[k] || pitchInFlightRef.current.has(k)) return;
    pitchInFlightRef.current.add(k);
    getPitch(opened, data.query, data.dataVersion, lang)
      .then((pitch) => setPitches((p) => ({ ...p, [k]: { status: "ready", pitch } })))
      .catch((e) => setPitches((p) => ({ ...p, [k]: { status: "error", code: e instanceof ApiError ? e.code : "internal" } })))
      .finally(() => {
        pitchInFlightRef.current.delete(k);
      });
  }, [aiOn, opened, data, dataQueryKey, lang, pitches]);
  const openDetail = useCallback(
    (id: string, atPitch = false) => {
      if (!openId && listPanelRef.current) savedScrollRef.current = listPanelRef.current.scrollTop;
      setOpenId(id);
      setPinnedId(id);
      setHoverId(null);
      if (atPitch) setTimeout(() => document.getElementById("pitch")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 340);
    },
    [openId, reduce],
  );
  const closeDetail = useCallback(() => setOpenId(null), []);
  // Reset left-panel scroll when entering or switching detail; restore list scroll on return.
  useEffect(() => {
    const el = listPanelRef.current;
    if (!el) return;
    if (openId) {
      el.scrollTop = 0;
    } else {
      const target = savedScrollRef.current;
      const timer = setTimeout(() => {
        if (listPanelRef.current) listPanelRef.current.scrollTop = target;
      }, 260);
      return () => clearTimeout(timer);
    }
  }, [openId]);
  // Keyboard navigation while detail is open: Escape closes on desktop, Left/Right step between Opportunities.
  useEffect(() => {
    if (!opened) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape" && isLg && !document.querySelector("[role=dialog]")) {
        setOpenId(null);
      } else if (e.key === "ArrowLeft" && prevOpp) {
        e.preventDefault();
        openDetail(prevOpp.id);
      } else if (e.key === "ArrowRight" && nextOpp) {
        e.preventDefault();
        openDetail(nextOpp.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opened, isLg, prevOpp, nextOpp, openDetail]);

  /* ---------- asking ---------- */
  const [ask, setAsk] = useState<AskState>({ status: "idle", unknownNames: [] });
  const submitQuestion = (text: string) => {
    addRecentQuestion(text);
    setAsk({ status: "busy" });
    interpret(text, lang)
      .then((r) => {
        setQuery(r.query);
        setPinnedId(null);
        setAsk({ status: "idle", unknownNames: r.warnings.filter((w) => w.code === "unknown_name").map((w) => w.params.name) });
      })
      .catch((e) => setAsk({ status: "error", code: e instanceof ApiError ? e.code : "internal" }));
  };

  /* ---------- filters ---------- */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const closeFilters = useCallback(() => setFiltersOpen(false), []);
  const chips = effective && meta && names ? chipsFor(effective, meta, names, t) : [];
  const panelCount = chips.filter((c) => PANEL_FIELDS.includes(c.field)).length;
  const update = (patch: Partial<Query>) => setQuery({ ...(effective ?? defaultQuery()), ...patch });

  const anchorItems = useMemo<SelectItem[]>(() => {
    if (!meta || !names) return [];
    const local = (r: { nameRo: string; nameEn: string }) => (lang === "ro" ? r.nameRo : r.nameEn);
    return [
      ...meta.talents.map((x) => ({ value: `talent:${x.id}`, label: x.name, detail: names.enumLabel("talentType", x.type), group: t("ask.groupTalent") })),
      ...meta.projects
        .filter((x) => x.parentId === null)
        .map((x) => ({ value: `project:${x.id}`, label: x.title, detail: names.enumLabel("projectType", x.type), group: t("ask.groupProject") })),
      ...meta.brands.map((x) => ({ value: `brand:${x.id}`, label: x.name, group: t("ask.groupBrand") })),
      ...meta.genres.map((x) => ({ value: `genre:${x.id}`, label: local(x), group: t("ask.groupGenre") })),
      ...meta.audienceSegments.map((x) => ({ value: `segment:${x.id}`, label: local(x), group: t("ask.groupSegment") })),
    ];
  }, [meta, names, lang, t]);

  const setAnchor = (value: string | null) => {
    const base = effective ?? defaultQuery();
    const [type, id] = value ? (value.split(/:(.*)/) as [AnchorType, string]) : [null, null];
    const d = defaultQuery(type, id);
    const excludeTalentIds = type === "talent" && id ? base.excludeTalentIds.filter((x) => x !== id) : base.excludeTalentIds;
    setQuery({ ...base, anchorType: type, anchorId: id, resultType: d.resultType, goal: d.goal, excludeTalentIds });
    setPinnedId(null);
    setOpenId(null);
  };

  const resultValue = !effective ? "" : effective.resultType === "people" ? "people" : `g${effective.groupSize}`;
  const groupsAllowed = !effective?.anchorType || effective.anchorType === "talent";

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
  const answerLine = data
    ? data.query.resultType === "people"
      ? t(list.length === 1 ? "results.answerPeopleOne" : "results.answerPeople", { n: list.length, anchor: data.anchor?.name ?? "" })
      : t(list.length === 1 ? "results.answerGroupsOne" : "results.answerGroups", { n: list.length })
    : "";

  const examples = [t("ask.example1"), t("ask.example2"), t("ask.example3")];
  const firstVisit = restored && !effective;
  // Before the first answer, from 1024 px: the Composer in the middle of the stage, no list.
  const hero = isLg && firstVisit && aiOn;

  /* ---------- render ---------- */
  const center =
    effective || meta ? (
      <>
        <Select
          className="w-full lg:w-72"
          label={t("ask.anchor")}
          placeholder={t("ask.anchorNone")}
          searchPlaceholder={t("ask.anchorSearch")}
          clearLabel={t("ask.anchorClear")}
          emptyLabel={t("ask.anchorEmpty")}
          items={anchorItems}
          value={effective?.anchorType ? `${effective.anchorType}:${effective.anchorId}` : null}
          onChange={setAnchor}
          onClear={() => setAnchor(null)}
        />
        <SegmentedControl
          label={t("filters.resultType")}
          value={resultValue}
          onChange={(v) =>
            v === "people" ? update({ resultType: "people" }) : update({ resultType: "groups", groupSize: v === "g3" ? 3 : 2 })
          }
          options={[
            { value: "people", label: t("ask.resultPeople"), disabled: !effective?.anchorType },
            { value: "g2", label: t("ask.resultGroup", { n: 2 }), disabled: !groupsAllowed },
            { value: "g3", label: t("ask.resultGroup", { n: 3 }), disabled: !groupsAllowed },
          ]}
        />
        <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} className="h-11 lg:h-9" disabled={!effective}>
          {t("ask.filters")}
          {panelCount > 0 && <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-text px-1.5 text-text-on-light">{panelCount}</span>}
        </Button>
      </>
    ) : null;

  const dockRow = effective && (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <SegmentedControl
        label={t("filters.goal")}
        value={effective.goal}
        onChange={(goal) => update({ goal })}
        options={goalSchema.options.map((g) => ({ value: g, label: names?.enumLabel("goal", g) ?? g }))}
      />
      {effective.resultType === "groups" && (
        <Switch checked={effective.differentDivisions} onChange={(differentDivisions) => update({ differentDivisions })} label={t("filters.differentDivisions")} />
      )}
    </div>
  );

  const askStatus =
    ask.status === "busy" ? (
      <div className="mt-2 flex items-center gap-3 px-1 text-xs text-text-muted" role="status">
        <span className="relative h-0.5 w-16 overflow-hidden rounded-full bg-meter-track">
          <motion.span
            className="absolute inset-y-0 w-1/3 rounded-full bg-meter-fill"
            animate={reduce ? undefined : { left: ["-33%", "100%"] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
        </span>
        {t("ask.progress")}
      </div>
    ) : ask.status === "error" ? (
      <div className="mt-2">
        <Notice kind="error">{t(`errors.${ask.code}` as MessageKey)}</Notice>
      </div>
    ) : ask.unknownNames.length > 0 ? (
      <div className="mt-2 flex flex-col gap-1">
        {ask.unknownNames.map((n) => (
          <Notice key={n} kind="info">
            {t("warnings.unknown_name", { name: n })}
          </Notice>
        ))}
      </div>
    ) : null;

  const listContent = (
    <>
      {firstVisit && aiOn && !hero && (
        <div className="py-2">
          <h1 className="text-xl font-semibold text-balance">{t("ask.greeting")}</h1>
          <p className="mt-3 text-base text-text-muted">{t("ask.greetingSub")}</p>
        </div>
      )}

      {metaError && <Notice kind="error">{t(`errors.${metaError}` as MessageKey)}</Notice>}

      {runError && runError.key === queryKey && <Notice kind="error">{t(`errors.${runError.code}` as MessageKey)}</Notice>}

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
          <h1 className="text-xl font-semibold text-balance">{answerLine}</h1>
          <p className="tabular mt-2 text-xs text-text-subtle">{t("results.dataVersion", { n: data.dataVersion })}</p>
          {hiddenTotal > 0 && (
            <p className="mt-1 text-xs text-text-muted">{t(hiddenTotal === 1 ? "results.hiddenOne" : "results.hidden", { n: hiddenTotal, reasons: hiddenReasons })}</p>
          )}

          {chips.length > 0 && (
            <div className="mt-4">
              <FilterChipRow
                t={t}
                onMore={() => setFiltersOpen(true)}
                items={chips.map((c) => ({
                  key: c.field,
                  label: c.label,
                  chip: (
                    <FilterChip
                      label={c.label}
                      value={c.value}
                      removeLabel={t("filters.remove", { label: c.label })}
                      onRemove={c.removable ? () => effective && setQuery(resetField(effective, c.field)) : undefined}
                    />
                  ),
                }))}
                end={
                  chips.filter((c) => c.removable).length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setQuery(defaultQuery())}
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
              <Notice kind="info">{t("warnings.anchor_unavailable", { name: data.anchor?.name ?? "" })}</Notice>
            </div>
          )}

          {list.length === 0 ? (
            <EmptyState
              text={t("results.empty")}
              action={<Button onClick={() => effective && setQuery(defaultQuery(effective.anchorType, effective.anchorId))}>{t("results.clearFilters")}</Button>}
            />
          ) : (
            <motion.ol
              key={answer?.key}
              className="mt-6 flex flex-col gap-1"
              initial="hidden"
              animate="shown"
              variants={{ shown: { transition: { staggerChildren: reduce ? 0 : 0.04, delayChildren: reduce ? 0 : 0.12 } } }}
            >
              {list.map((o, i) => (
                <motion.li
                  key={o.id}
                  className={i === 0 ? "mb-2" : ""}
                  variants={{
                    hidden: reduce ? { opacity: 1 } : { opacity: 0, y: 8 },
                    shown: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
                  }}
                >
                  {i === 0 ? (
                    <FirstCard
                      o={o}
                      list={list}
                      meta={meta}
                      t={t}
                      names={names}
                      aiOn={aiOn}
                      active={active?.id === o.id}
                      pinned={pinnedId === o.id}
                      onHover={setHoverId}
                      onPin={pin}
                      onOpen={openDetail}
                      countKey={answer?.key ?? ""}
                    />
                  ) : (
                    <OpportunityRow
                      o={o}
                      list={list}
                      meta={meta}
                      t={t}
                      names={names}
                      rank={i + 1}
                      active={active?.id === o.id}
                      pinned={pinnedId === o.id}
                      onHover={setHoverId}
                      onPin={pin}
                      onOpen={openDetail}
                    />
                  )}
                </motion.li>
              ))}
            </motion.ol>
          )}
        </div>
      )}
    </>
  );

  const detailInList = isLg && opened && data && meta && names;
  const listOffset = "lg:left-[calc(var(--list-width)+var(--spacing)*4)]";

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden"
      style={{ "--active-division": activeDivision === null ? "transparent" : divisionVar(activeDivision), transition: "--active-division .7s" } as CSSProperties}
    >
      <Backdrop divisionIndex={activeDivision} />
      <Header t={t} lang={lang} onLang={setLang} aiOn={aiOn} onAi={setAiOn} pendingCount={meta?.pendingProposalCount ?? 0} current="ask" center={center} />

      <main className="flex flex-col gap-4 px-4 pt-4 pb-16 md:px-6 lg:fixed lg:inset-x-0 lg:top-14 lg:bottom-0 lg:block lg:p-0">
        {/* Stage: the Disc, from 1024 px. It takes the whole width until the first answer. */}
        {meta && names && (
          <section
            aria-label={t("disc.label")}
            className={`hidden transition-[left,opacity] duration-700 ease-out lg:absolute lg:inset-y-0 lg:right-0 lg:block ${hero ? "lg:left-0 lg:opacity-45" : `${listOffset} lg:opacity-100`}`}
          >
            <Disc
              meta={meta}
              answer={data}
              activeId={active?.id ?? null}
              turnToId={turnTo?.id ?? null}
              detailOpen={!!opened}
              hero={hero}
              pinned={pinned}
              onHover={(id) => !opened && setHoverId(id)}
              onPin={(id) => (opened ? openDetail(id) : pin(id))}
              onOpen={openDetail}
              onSelectAnchor={(id) => setAnchor(`talent:${id}`)}
              t={t}
              names={names}
            />
          </section>
        )}

        {/* Composer: in the middle of the stage before the first answer, then in its dock; in the flow below 1024 px */}
        {(aiOn || effective) && (
          <div
            className={`order-1 lg:pointer-events-none lg:absolute lg:inset-y-0 lg:right-0 lg:z-20 lg:flex lg:flex-col lg:items-center lg:px-6 ${
              hero ? "lg:left-0 lg:justify-center lg:pb-24" : `${listOffset} lg:justify-end lg:pb-6`
            }`}
          >
            <AnimatePresence>
              {hero && (
                <motion.div
                  key="greeting"
                  className="pointer-events-none mb-6 w-full max-w-2xl text-center"
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h1 className="text-2xl font-semibold text-balance">{t("ask.greeting")}</h1>
                  <p className="mx-auto mt-3 max-w-lg text-base text-text-muted">{t("ask.greetingSub")}</p>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div
              layout={reduce ? false : "position"}
              transition={SPRING}
              className={`glass rounded-panel p-3 lg:pointer-events-auto lg:w-full lg:max-w-2xl ${hero ? "glass-strong" : ""}`}
            >
              {aiOn && (
                <Composer
                  t={t}
                  busy={ask.status === "busy"}
                  examples={examples}
                  recent={recentQuestions}
                  onSubmit={submitQuestion}
                  autoFocus={firstVisit}
                  status={askStatus}
                  hero={hero}
                />
              )}
              {dockRow && <div className={aiOn ? "mt-3" : ""}>{dockRow}</div>}
            </motion.div>
            {hero && metaError && (
              <div className="mt-3 w-full max-w-2xl lg:pointer-events-auto">
                <Notice kind="error">{t(`errors.${metaError}` as MessageKey)}</Notice>
              </div>
            )}
          </div>
        )}

        {/* Left panel: the result list, or the detail of one Opportunity in its place */}
        <AnimatePresence>
          {!hero && (
            <motion.section
              ref={listPanelRef}
              key="list-panel"
              aria-label={t("results.label")}
              aria-busy={loading}
              initial={reduce || !isLg ? false : { opacity: 0, x: -32 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ ...SPRING, delay: reduce ? 0 : 0.1 }}
              className={`${detailInList ? "glass-strong glow-corner" : "glass"} scrollbar-quiet order-2 rounded-panel p-4 md:p-6 lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:z-10 lg:w-[var(--list-width)] lg:overflow-y-auto`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {detailInList ? (
                  <motion.div
                    key={`detail-${opened.id}`}
                    initial={reduce ? false : { opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={closeDetail}
                        className="-ml-2 inline-flex h-11 items-center gap-2 rounded-control px-2 text-xs text-text-muted hover:bg-raised hover:text-text lg:h-9"
                      >
                        <ArrowLeft aria-hidden className="size-4" />
                        {t("card.backToList")}
                      </button>
                      {list.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!prevOpp}
                            onClick={() => prevOpp && openDetail(prevOpp.id)}
                            aria-label={t("card.prev")}
                            className="grid size-11 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-30 lg:size-8"
                          >
                            <ChevronLeft aria-hidden className="size-4" />
                          </button>
                          <span className="tabular min-w-10 text-center text-xs text-text-subtle">
                            {t("card.position", { n: openedIndex + 1, total: list.length })}
                          </span>
                          <button
                            type="button"
                            disabled={!nextOpp}
                            onClick={() => nextOpp && openDetail(nextOpp.id)}
                            aria-label={t("card.next")}
                            className="grid size-11 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-30 lg:size-8"
                          >
                            <ChevronRight aria-hidden className="size-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    <CardDetailTitle o={opened} answer={data} meta={meta} t={t} names={names} />
                    <div className="mt-6">
                      <CardDetail o={opened} meta={meta} aiOn={aiOn} pitch={pitches[pitchKey(opened.id)]} t={t} names={names} />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="list"
                    initial={reduce ? false : { opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {listContent}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {!isLg && opened && data && meta && names && (
        <Panel
          open={!!opened}
          onClose={closeDetail}
          closeLabel={t("card.close")}
          lit
          title={
            <div>
              {list.length > 1 && (
                <div className="mb-3 flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!prevOpp}
                    onClick={() => prevOpp && openDetail(prevOpp.id)}
                    aria-label={t("card.prev")}
                    className="grid size-11 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-30"
                  >
                    <ChevronLeft aria-hidden className="size-4" />
                  </button>
                  <span className="tabular min-w-10 text-center text-xs text-text-subtle">
                    {t("card.position", { n: openedIndex + 1, total: list.length })}
                  </span>
                  <button
                    type="button"
                    disabled={!nextOpp}
                    onClick={() => nextOpp && openDetail(nextOpp.id)}
                    aria-label={t("card.next")}
                    className="grid size-11 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-30"
                  >
                    <ChevronRight aria-hidden className="size-4" />
                  </button>
                </div>
              )}
              <CardDetailTitle o={opened} answer={data} meta={meta} t={t} names={names} />
            </div>
          }
        >
          <CardDetail o={opened} meta={meta} aiOn={aiOn} pitch={pitches[pitchKey(opened.id)]} t={t} names={names} />
        </Panel>
      )}

      {effective && meta && names && (
        <FiltersPanel open={filtersOpen} onClose={closeFilters} query={effective} onApply={setQuery} meta={meta} t={t} names={names} />
      )}
    </div>
  );
}
