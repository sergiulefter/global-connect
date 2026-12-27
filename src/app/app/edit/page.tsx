"use client";

import { Check, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Backdrop } from "@/components/Backdrop";
import { Button } from "@/components/Button";
import { EditBox } from "@/components/EditBox";
import { EmptyState } from "@/components/EmptyState";
import { Globe } from "@/components/Globe";
import type { GlobeAnswer } from "@/components/globe-map";
import { Header } from "@/components/Header";
import { Notice } from "@/components/Notice";
import { ProposalCard } from "@/components/ProposalCard";
import { proposalMembers } from "@/components/proposal-rows";
import { Skeleton } from "@/components/Skeleton";
import { Tabs } from "@/components/Tabs";
import { Toast, type ToastMessage } from "@/components/Toast";
import type { MessageKey } from "@/i18n/messages";
import { makeNames } from "@/i18n/sentences";
import type { Meta } from "@/shared/api";
import type { Proposal } from "@/shared/proposal";
import { ApiError, decideProposal, extract, getMeta, getProposals } from "@/app/api-client";
import { useApp } from "@/app/providers";

type Tab = "pending" | "history";
type ExtractState = { status: "idle" } | { status: "busy" } | { status: "empty" } | { status: "error"; code: string; uncertain: boolean };
const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : "internal");
const EASE = [0.22, 1, 0.36, 1] as const;
const LG = "(min-width: 1024px)";
const subscribeLg = (cb: () => void) => {
  const m = window.matchMedia(LG);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/**
 * The Edit screen (screens/edit.md): the one place where data is changed.
 * From 1024 px it has the stage of the Ask screen: the Proposals in the left
 * panel, the Globe lighting what the selected Proposal touches.
 */
export default function EditPage() {
  const { t, lang, setLang, aiOn, setAiOn } = useApp();
  const reduce = useReducedMotion();
  const isLg = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => true);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [pending, setPending] = useState<Proposal[] | null>(null);
  const [history, setHistory] = useState<Proposal[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [text, setText] = useState("");
  const [extracting, setExtracting] = useState<ExtractState>({ status: "idle" });
  const [deciding, setDeciding] = useState<Set<string>>(new Set());
  const [refusals, setRefusals] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  // The Proposal just decided stays on the Globe while its toast shows: the change happens where it is seen.
  const [justDecided, setJustDecided] = useState<Proposal | null>(null);
  const toastCount = useRef(0);
  const hideToast = useCallback(() => {
    setToast(null);
    setJustDecided(null);
  }, []);
  const showToast = (text: string, icon: ToastMessage["icon"]) => setToast({ id: ++toastCount.current, text, icon });

  // Names in Proposals and on the Globe come from Meta, which changes with every approval.
  const revision = useRef(0);
  const refreshing = useRef(false);
  const load = useCallback(async () => {
    const version = ++revision.current;
    refreshing.current = true;
    try {
      const [m, p, h] = await Promise.all([getMeta(), getProposals("pending"), getProposals("decided")]);
      if (version !== revision.current) return;
      setMeta(m);
      setPending(p);
      setHistory(h);
      setLoadError(null);
    } catch (e) {
      if (version === revision.current) setLoadError(codeOf(e));
    } finally {
      if (version === revision.current) refreshing.current = false;
    }
  }, []);
  useEffect(() => {
    // Loading data on mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const names = useMemo(() => (meta ? makeNames(meta, lang) : null), [meta, lang]);
  const list = tab === "pending" ? pending : history;
  const active = list?.find((p) => p.id === hoverId) ?? list?.find((p) => p.id === selectedId) ?? list?.[0] ?? null;
  const shown = useMemo(() => (justDecided ? [justDecided] : list), [justDecided, list]);
  const onGlobe = justDecided ?? active;
  const globeAnswer = useMemo<GlobeAnswer | null>(
    () => (meta && shown?.length ? { opportunities: shown.map((p) => ({ id: p.id, members: proposalMembers(p, meta) })) } : null),
    [meta, shown],
  );
  const globeMembers = onGlobe && meta ? proposalMembers(onGlobe, meta) : [];
  const globeCaption = onGlobe
    ? [
        t("edit.globeCaption", { n: String((shown?.indexOf(onGlobe) ?? 0) + 1).padStart(2, "0") }),
        t(`enum.proposalEntity.${onGlobe.entity}` as MessageKey),
        t(`enum.proposalStatus.${onGlobe.status}` as MessageKey),
      ].join(" · ")
    : undefined;

  const select = (id: string, scroll = false) => {
    setSelectedId(id);
    if (scroll) document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  };

  const submit = async (value: string) => {
    setExtracting({ status: "busy" });
    try {
      const made = await extract(value, lang);
      if (made.length === 0) return setExtracting({ status: "empty" });
      if (refreshing.current) void load();
      setPending((current) => [...made, ...(current ?? []).filter(p => !made.some(next => next.id === p.id))]);
      setTab("pending");
      setSelectedId(made[0].id);
      setText(current => current.trim() === value ? "" : current);
      setExtracting({ status: "idle" });
      showToast(t("edit.toastSent"), "check");
    } catch (e) {
      // A response can disappear after the server stored the Proposals.
      // Refresh the lists without repeating the write.
      const uncertain = !(e instanceof ApiError) || e.uncertain;
      setExtracting({ status: "error", code: codeOf(e), uncertain });
      if (uncertain) {
        setTab("pending");
        void load();
      }
    }
  };

  const decide = async (p: Proposal, decision: "approve" | "reject") => {
    setDeciding((s) => new Set(s).add(p.id));
    try {
      const { proposal } = await decideProposal(p.id, decision, lang);
      if (refreshing.current) void load();
      setPending((current) => current?.filter((x) => x.id !== p.id) ?? null);
      setHistory((current) => [proposal, ...(current ?? []).filter(p => p.id !== proposal.id)]);
      showToast(t(decision === "approve" ? "edit.toastApproved" : "edit.toastRejected"), decision === "approve" ? "check" : "x");
      setJustDecided(proposal);
      // The Globe redraws from the new Active Data: an added record appears, a removed one leaves.
      if (decision === "approve") getMeta().then(setMeta, () => {});
    } catch (e) {
      const code = codeOf(e);
      if (code === "already_decided") void load();
      else setRefusals((r) => ({ ...r, [p.id]: code }));
    } finally {
      setDeciding((s) => {
        const next = new Set(s);
        next.delete(p.id);
        return next;
      });
    }
  };

  const extractStatus =
    extracting.status === "empty" || extracting.status === "error" ? (
      <div className="mt-3">
        <Notice kind={extracting.status === "empty" ? "info" : "error"}>
          {extracting.status === "empty" ? t("edit.noChange") : t(`errors.${extracting.code}` as MessageKey)}
        </Notice>
        {extracting.status === "error" && extracting.uncertain && <>
          <p className="mt-2 text-xs text-text-muted">{t("edit.checkPending")}</p>
          <Button size="sm" className="mt-2" onClick={() => void load()}>{t("edit.refresh")}</Button>
        </>}
      </div>
    ) : null;

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden">
      <Backdrop divisionIndex={null} globe={isLg} />
      <Header t={t} lang={lang} onLang={setLang} aiOn={aiOn} onAi={setAiOn} pendingCount={pending?.length ?? meta?.pendingProposalCount ?? 0} current="edit" />

      <main className="flex flex-col gap-4 px-4 pt-4 pb-16 md:px-6 lg:fixed lg:inset-x-0 lg:top-14 lg:bottom-0 lg:block lg:p-0">
        {isLg && meta && names && (
          <section aria-label={t("globe.label")} className="hidden lg:absolute lg:inset-y-0 lg:right-0 lg:left-[calc(var(--list-width)+var(--spacing)*4)] lg:block">
            <Globe
              meta={meta}
              names={names}
              t={t}
              dock={false}
              caption={globeCaption}
              title={globeMembers.length ? globeMembers.map((m) => m.name).join(" · ") : (onGlobe?.summary ?? "")}
              hero={false}
              answer={globeAnswer}
              detail={!!globeAnswer}
              activeId={onGlobe?.id ?? null}
              pinned={selectedId}
              onHover={setHoverId}
              onPin={(id) => select(id, true)}
              onOpen={(id) => select(id, true)}
              onSelect={() => {}}
            />
          </section>
        )}

        <section
          aria-label={t("edit.panelLabel")}
          className="glass scrollbar-quiet rounded-panel p-4 md:p-6 lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:z-10 lg:w-(--list-width) lg:overflow-y-auto"
        >
          <h1 className="text-xl font-semibold text-balance">{t("edit.title")}</h1>
          <p className="mt-2 text-base text-text-muted">{t("edit.subtitle")}</p>

          <div className="mt-6">
            {aiOn ? (
              <EditBox
                t={t}
                text={text}
                onText={(value) => {
                  setText(value);
                  if (extracting.status === "empty") setExtracting({ status: "idle" });
                }}
                onSubmit={submit}
                busy={extracting.status === "busy"}
                examples={[t("edit.example1"), t("edit.example2")]}
                status={extractStatus}
              />
            ) : (
              <p className="text-base text-text-muted">
                {t("edit.aiOff")}{" "}
                <Link href="/app" prefetch={false} className="focus-ring rounded-control text-text hover:underline">
                  {t("edit.aiOffLink")}
                </Link>
              </p>
            )}
          </div>

          <div className="mt-8">
            <Tabs
              label={t("edit.tabsLabel")}
              idPrefix="edit"
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "pending", label: <>{t("edit.tabPending")}<span className="tabular text-text-subtle">{pending?.length ?? ""}</span></> },
                { value: "history", label: t("edit.tabHistory") },
              ]}
            />

            <div role="tabpanel" id={`edit-panel-${tab}`} aria-labelledby={`edit-tab-${tab}`} className="mt-4">
              {loadError && <Notice kind="error">{t(`errors.${loadError}` as MessageKey)}</Notice>}
              {!loadError && (!list || !meta) && (
                <div className="flex flex-col gap-3" aria-hidden>
                  <Skeleton className="h-56 w-full" />
                  <Skeleton className="h-56 w-full" />
                </div>
              )}
              {list && meta && list.length === 0 && <EmptyState text={t(tab === "pending" ? "edit.emptyPending" : "edit.emptyHistory")} />}
              {list && meta && (
                <ul className="flex flex-col gap-3">
                  <AnimatePresence initial={false} mode="popLayout">
                    {list.map((p, i) => {
                      const refusal = refusals[p.id];
                      const stale = refusal === "proposal_stale";
                      const working = deciding.has(p.id);
                      return (
                        <motion.li
                          key={p.id}
                          layout={!reduce}
                          initial={reduce ? false : { opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, transition: { duration: 0.16 } }}
                          transition={{ duration: 0.24, ease: EASE }}
                        >
                          <ProposalCard
                            p={p}
                            meta={meta}
                            t={t}
                            lang={lang}
                            number={i + 1}
                            selected={active?.id === p.id}
                            onSelect={() => select(p.id)}
                            onHover={(on) => setHoverId(on ? p.id : null)}
                            notice={refusal ? t(stale ? "edit.stale" : (`errors.${refusal}` as MessageKey)) : null}
                            actions={
                              <>
                                <Button onClick={() => decide(p, "reject")} disabled={working}>
                                  <X aria-hidden className="size-4" />
                                  {t("edit.reject")}
                                </Button>
                                <Button variant="primary" onClick={() => decide(p, "approve")} disabled={working || stale}>
                                  <Check aria-hidden className="size-4" />
                                  {t("edit.approve")}
                                </Button>
                              </>
                            }
                          />
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>

      <Toast message={toast} onDone={hideToast} />
    </div>
  );
}
