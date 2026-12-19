"use client";

import { useState, type ReactNode } from "react";
import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { defaultQuery, type Meta } from "@/shared/api";
import {
  communicationStyleSchema,
  energyLevelSchema,
  platformSchema,
  projectTypeSchema,
  roleSchema,
  talentTypeSchema,
} from "@/shared/enums";
import { mergeConstraints } from "@/shared/pitchConstraints";
import { constraintLabel } from "./PitchRequests";
import { PositionEditor } from "./Positions";
import { supportsPairHistory, collaborationSchema, connectionPreferenceSchema, fixedIdea, goalSchema, outsideMusic, openPlaces, querySchema, type Query } from "@/shared/query";
import { profileSchema } from "@/shared/condition";
import { PairHistoryEditor } from "./PairHistory";
import { ProjectFactFilters } from "./ProjectFactFilters";
import { GroupConditionEditor } from "./GroupConditionEditor";
import { Choice, ConditionEditor } from "./ConditionEditor";
import { Button } from "./Button";
import { DateRange } from "./DateRange";
import { Panel } from "./Panel";
import { SegmentedControl } from "./SegmentedControl";
import { Select } from "./Select";
import { Switch } from "./Switch";
import { TextInput } from "./TextInput";
import { X } from "lucide-react";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line py-5">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="mb-3 text-xs font-medium text-text-subtle">
        {title}
      </p>
      {children}
    </fieldset>
  );
}

function Toggles<T extends string>({
  values,
  selected,
  label,
  onChange,
  single = false,
}: {
  values: readonly T[];
  selected: readonly T[];
  label: (v: T) => string;
  onChange: (next: T[]) => void;
  single?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {values.map((v) => {
        const on = selected.includes(v);
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(single ? (on ? [] : [v]) : on ? selected.filter((x) => x !== v) : [...selected, v])}
            className={`min-h-9 rounded-full px-3 text-xs transition-colors duration-150 ${
              on ? "bg-text text-text-on-light" : "bg-raised text-text-muted hover:text-text"
            }`}
          >
            {label(v)}
          </button>
        );
      })}
    </div>
  );
}

/** "Filters" side panel: every Query field not always visible, with Reset and Apply. */
export function FiltersPanel({
  open,
  onClose,
  query,
  onApply,
  meta,
  t,
  names,
}: {
  open: boolean;
  onClose: () => void;
  query: Query;
  onApply: (q: Query) => void;
  meta: Meta;
  t: Translate;
  names: Names;
}) {
  const [draft, setDraft] = useState(query);
  const [brief, setBrief] = useState("");
  const [seen, setSeen] = useState(query);
  if (seen !== query) {
    setBrief("");
    setSeen(query);
    setDraft(query);
  }
  const set = (patch: Partial<Query>) => setDraft((d) => ({ ...d, ...patch }));
  const local = (r: { nameRo: string; nameEn: string }) => (names.lang === "ro" ? r.nameRo : r.nameEn);
  const fixed = fixedIdea(draft);
  const editMembers = (field: "additionalTalentIds" | "excludeTalentIds", ids: string[]) => {
    if (field !== "additionalTalentIds" || draft.resultType !== "ideas") return set({ [field]: ids });
    if (!ids.length) setBrief("");
    set({ additionalTalentIds: ids, groupSize: ids.length === 2 ? 3 : 2,
      ...(!ids.length && { ideaConstraints: undefined, nonMusic: undefined }) });
  };
  const requirements = fixed && brief.trim() ? mergeConstraints(draft.ideaConstraints ?? [], brief) : undefined;
  const recognized = !fixed || !brief.trim() || !!mergeConstraints([], brief)?.length;
  const validQuery = querySchema.safeParse(draft).success;
  const valid = recognized && requirements !== null && validQuery;
  const reset = () => {
    setBrief("");
    if (draft.projectFacts) return setDraft(defaultQuery());
    const d = defaultQuery(draft.anchorType, draft.anchorId);
    setDraft({ ...d, intent: draft.intent, additionalTalentIds: draft.additionalTalentIds, resultType: draft.resultType, groupSize: draft.groupSize, goal: draft.goal, differentDivisions: draft.differentDivisions });
  };

  return (
    <Panel
      open={open}
      onClose={onClose}
      closeLabel={t("card.close")}
      title={<h2 className="text-lg font-semibold">{t("filters.title")}</h2>}
      footer={
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={reset}>
            {t("filters.reset")}
          </Button>
          <Button
            disabled={!valid}
            variant="primary"
            onClick={() => {
              onApply(requirements ? { ...draft, ideaConstraints: requirements } : draft);
              onClose();
            }}
          >
            {t("filters.apply")}
          </Button>
        </div>
      }
    >
      <Group title={t("filters.intent")}>
        <SegmentedControl className="w-full [&_button]:flex-1 [&_button]:whitespace-normal" label={t("filters.intent")} value={draft.projectFacts ? "credits" : draft.intent}
          options={[{ value: "rank", label: t("history.rank") }, { value: "facts", label: t("history.facts") },
            { value: "credits", label: t("credits.mode") }]}
          onChange={(intent) => {
            if (intent === "credits") {
              if (!draft.projectFacts) setDraft({ ...defaultQuery(), intent: "facts", resultType: "projects",
                projectFacts: { kind: "projects", talentId: draft.anchorType === "talent" ? draft.anchorId ?? "" : "" } });
              return;
            }
            if (draft.projectFacts) return setDraft({ ...defaultQuery(), intent, resultType: "people" });
            set(intent === "facts" ? {
              intent, simultaneous: false, ideaConstraints: undefined, nonMusic: undefined, resultType: "people", additionalTalentIds: [],
              anchorType: null, anchorId: null, roleSlots: [], positions: [], groupConditions: [], differentDivisions: false,
              projectType: null, budget: null, periodStart: null, periodEnd: null, collaboration: "any", pairHistory: undefined,
              connectionPreference: "auto", profile: "auto", goal: "balanced",
            } : { intent });
          }} />
      </Group>
      {draft.projectFacts ? (
        <ProjectFactFilters request={draft.projectFacts} change={(projectFacts) => set({ projectFacts })} t={t} names={names} meta={meta} />
      ) : <>
      {draft.unverified.map((phrase, i) => <div key={i} className="mb-3 text-sm">
        <p>{t("history.unverified", { text: phrase })}</p>
        <Button size="sm" onClick={() => set({ unverified: draft.unverified.filter((_, n) => n !== i) })}>{t("history.remove")}</Button>
      </div>)}
      <Group title={t("filters.condition")}>
        <ConditionEditor labels={{ t, names, meta }} node={draft.condition} change={(condition) => set({ condition })} />
        {!validQuery && <p role="alert" className="mt-2 text-sm">{t("history.invalid")}</p>}
      </Group>
      {draft.intent === "rank" && <>
      {(draft.anchorType === "project" || draft.resultType === "projects") && (
        <Group title={t("filters.simultaneous")}>
          <Switch checked={draft.simultaneous} onChange={(simultaneous) => set({ simultaneous })} label={t("capacity.require")} />
        </Group>
      )}
      <Group title={t("filters.goal")}>
        <SegmentedControl
          label={t("filters.goal")}
          className="w-full [&_button]:flex-1 [&_button]:whitespace-normal"
          value={draft.goal}
          onChange={(goal) => set({ goal })}
          options={goalSchema.options.map((g) => ({ value: g, label: names.enumLabel("goal", g) }))}
        />
      </Group>
      {(draft.resultType === "groups" || draft.resultType === "ideas") && (
        <Group title={t("filters.differentDivisions")}>
          <Switch checked={draft.differentDivisions} onChange={(differentDivisions) => set({ differentDivisions })} label={t("filters.differentDivisions")} />
        </Group>
      )}
      <Group title={t("filters.profile")}>
        <Toggles single values={profileSchema.options} selected={[draft.profile]} label={(v) => t(`history.${v}`)}
          onChange={(v) => set({ profile: v[0] ?? "auto" })} />
      </Group>
      <Group title={t("filters.connectionPreference")}>
        <Toggles single values={connectionPreferenceSchema.options} selected={[draft.connectionPreference]}
          label={(v) => t(`preference.${v}`)} onChange={(v) => set({ connectionPreference: v[0] ?? "auto" })} />
        <p aria-live="polite" className="mt-2 text-xs text-text-muted">
          {t(`preference.help.${draft.connectionPreference}`)}
        </p>
      </Group>
      {!fixed && (draft.resultType === "groups" || draft.resultType === "ideas") && <Group title={t("filters.groupConditions")}>
        <GroupConditionEditor labels={{ t, names, meta }} size={openPlaces(draft)} rules={draft.groupConditions}
          change={(groupConditions) => set({ groupConditions })} />
      </Group>}
      {!fixed && (draft.resultType === "groups" || draft.resultType === "ideas") && <Group title={t("filters.positions")}>
        <PositionEditor labels={{ t, names, meta }} query={draft} change={(positions) => set({ positions, roleSlots: [] })} />
      </Group>}
      {!fixed && (draft.resultType === "groups" || draft.resultType === "ideas") && !draft.positions.length && <Group title={t("filters.roleSlots")}>
        <div className="grid gap-2">
          {Array.from({ length: Math.min(openPlaces(draft), draft.roleSlots.length + 1) }, (_, i) =>
            <Choice key={i} label={t("history.slot", { n: i + 1 })} value={draft.roleSlots[i]}
              items={[["", t("history.none")], ...roleSchema.options.map((r): [string, string] => [r, names.enumLabel("role", r)])]}
              change={(value) => {
                const roleSlots = [...draft.roleSlots];
                if (value) roleSlots[i] = roleSchema.parse(value);
                else roleSlots.splice(i, 1);
                set({ roleSlots });
              }} />)}
        </div>
      </Group>}
      <Group title={t("filters.period")}>
        <DateRange
          start={draft.periodStart}
          end={draft.periodEnd}
          startLabel={t("filters.from")}
          endLabel={t("filters.to")}
          onChange={(periodStart, periodEnd) => set({ periodStart, periodEnd })}
        />
      </Group>

      <Group title={t("filters.collaboration")}>
        <SegmentedControl
          label={t("filters.collaboration")}
          value={draft.collaboration}
          onChange={(collaboration) => set({ collaboration })}
          options={(["any", "never_worked", "worked_before"] as const satisfies readonly (typeof collaborationSchema.options)[number][]).map((v) => ({
            value: v,
            label: names.enumLabel("collaboration", v),
          }))}
        />
      </Group>

      {supportsPairHistory(draft) && <PairHistoryEditor t={t} rules={draft.pairHistory}
        change={(pairHistory) => set({ pairHistory })} />}
      </>}
      <Group title={t("filters.includeExternal")}>
        <Switch checked={draft.includeExternal} onChange={(includeExternal) => set({ includeExternal })} label={t("filters.includeExternalLong")} />
      </Group>

      <Group title={t("filters.talentTypes")}>
        <Toggles values={talentTypeSchema.options} selected={draft.talentTypes} label={(v) => names.enumLabel("talentType", v)} onChange={(talentTypes) => set({ talentTypes })} />
      </Group>

      <Group title={t("filters.divisionIds")}>
        <Toggles
          values={meta.divisions.map((d) => d.id)}
          selected={draft.divisionIds}
          label={(v) => meta.divisions.find((d) => d.id === v)?.name ?? v}
          onChange={(divisionIds) => set({ divisionIds })}
        />
      </Group>

      <Group title={t("filters.roles")}>
        <Toggles values={roleSchema.options} selected={draft.roles} label={(v) => names.enumLabel("role", v)} onChange={(roles) => set({ roles })} />
      </Group>

      <Group title={t("filters.genreIds")}>
        <Toggles values={meta.genres.map((g) => g.id)} selected={draft.genreIds} label={(v) => local(meta.genres.find((g) => g.id === v)!)} onChange={(genreIds) => set({ genreIds })} />
      </Group>

      <Group title={t("filters.audienceSegmentIds")}>
        <Toggles
          values={meta.audienceSegments.map((s) => s.id)}
          selected={draft.audienceSegmentIds}
          label={names.segment}
          onChange={(audienceSegmentIds) => set({ audienceSegmentIds })}
        />
      </Group>

      <Group title={t("filters.skillIds")}>
        <Toggles values={meta.skills.map((s) => s.id)} selected={draft.skillIds} label={names.skill} onChange={(skillIds) => set({ skillIds })} />
      </Group>

      <Group title={t("filters.platforms")}>
        <Toggles values={platformSchema.options} selected={draft.platforms} label={(v) => names.enumLabel("platform", v)} onChange={(platforms) => set({ platforms })} />
      </Group>

      <Group title={t("filters.energyLevels")}>
        <Toggles values={energyLevelSchema.options} selected={draft.energyLevels} label={(v) => names.enumLabel("energyLevel", v)} onChange={(energyLevels) => set({ energyLevels })} />
      </Group>

      <Group title={t("filters.communicationStyles")}>
        <Toggles
          values={communicationStyleSchema.options}
          selected={draft.communicationStyles}
          label={(v) => names.enumLabel("communicationStyle", v)}
          onChange={(communicationStyles) => set({ communicationStyles })}
        />
      </Group>

      {draft.intent === "rank" && <>
      {fixed && <Group title={t("filters.ideaConstraints")}>
        <Switch checked={!!draft.nonMusic} label={t("filters.nonMusic")}
          onChange={(on) => set({ nonMusic: on ? true : undefined,
            projectType: on && draft.projectType && !outsideMusic(draft.projectType) ? null : draft.projectType })} />
        <div className="mt-3 grid gap-2">
          {draft.ideaConstraints?.map((c, i) => {
            const name = constraintLabel(c, t);
            return <button key={i} type="button" className="flex items-center gap-2 text-sm text-text-muted"
              aria-label={t("pitchConstraints.remove", { name })}
              onClick={() => set({ ideaConstraints: draft.ideaConstraints?.filter((_, j) => i !== j) })}>
              {name}<X aria-hidden className="size-4" />
            </button>;
          })}
          <TextInput label={t("formats.brief")} placeholder={t("formats.example")} value={brief}
            maxLength={200} onChange={(e) => setBrief(e.target.value)} />
          {brief.trim() && <p className="text-xs text-text-subtle" aria-live="polite">
            {requirements === null ? t("pitchConstraints.conflict") : !recognized ? t("formats.unsupported")
              : t("pitchConstraints.detected", { names: requirements?.map((c) => constraintLabel(c, t)).join(" · ") ?? "" })}
          </p>}
        </div>
      </Group>}
      <Group title={t("filters.projectType")}>
        <Toggles
          single
          values={draft.nonMusic ? projectTypeSchema.options.filter(outsideMusic) : projectTypeSchema.options}
          selected={draft.projectType ? [draft.projectType] : []}
          label={(v) => names.enumLabel("projectType", v)}
          onChange={(v) => set({ projectType: v[0] ?? null })}
        />
      </Group>

      <Group title={t("filters.budget")}>
        <TextInput
          label={t("filters.budgetLabel")}
          type="number"
          min={0}
          step={100}
          inputMode="numeric"
          value={draft.budget ?? ""}
          onChange={(e) => set({ budget: e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))) })}
        />
      </Group>

      </>}
      {(["additionalTalentIds", "excludeTalentIds"] as const).map((field) =>
        (field === "excludeTalentIds" || draft.resultType === "projects" || draft.resultType === "ideas") && (
          <Group key={field} title={t(`filters.${field}`)}>
            {field === "additionalTalentIds" && draft.resultType === "ideas" &&
              <p className="mb-2 text-xs text-text-subtle">{t("formats.fixedHint")}</p>}
            {(field === "excludeTalentIds" || (draft.additionalTalentIds.length < 2 && !draft.positions.length &&
              !draft.roleSlots.length && !draft.groupConditions.length)) && <Select
              label={t(field === "additionalTalentIds" ? "filters.addTalent" : "filters.excludeAdd")}
              placeholder=""
              searchPlaceholder={t("ask.anchorSearch")}
              clearLabel={t("card.close")}
              emptyLabel={t("ask.anchorEmpty")}
              value={null}
              items={meta.talents
                .filter((x) => !draft.excludeTalentIds.includes(x.id) && !draft.additionalTalentIds.includes(x.id) && x.id !== (draft.anchorType === "talent" ? draft.anchorId : null))
                .map((x) => ({ value: x.id, label: x.name, detail: names.enumLabel("talentType", x.type) }))}
              onChange={(id) => editMembers(field, [...draft[field], id])}
            />}
            {draft[field].length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {draft[field].map((id) => (
                  <li key={id} className="inline-flex h-8 items-center gap-1 rounded-full bg-raised pr-1 pl-3 text-xs">
                    {names.talent(id)}
                    <button
                      type="button"
                      aria-label={t("filters.removeValue", { value: names.talent(id) })}
                      onClick={() => editMembers(field, draft[field].filter((x) => x !== id))}
                      className="grid size-6 place-items-center rounded-full text-text-subtle hover:bg-line-strong hover:text-text"
                    >
                      <X aria-hidden className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Group>
        )
      )}
      </>}
    </Panel>
  );
}
