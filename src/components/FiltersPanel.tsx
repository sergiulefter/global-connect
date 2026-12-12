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
import { collaborationSchema, type Query } from "@/shared/query";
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
  const [seen, setSeen] = useState(query);
  if (seen !== query) {
    setSeen(query);
    setDraft(query);
  }
  const set = (patch: Partial<Query>) => setDraft((d) => ({ ...d, ...patch }));
  const local = (r: { nameRo: string; nameEn: string }) => (names.lang === "ro" ? r.nameRo : r.nameEn);
  const reset = () => {
    const d = defaultQuery(query.anchorType, query.anchorId);
    setDraft({ ...d, resultType: draft.resultType, groupSize: draft.groupSize, goal: draft.goal, differentDivisions: draft.differentDivisions });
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
            variant="primary"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            {t("filters.apply")}
          </Button>
        </div>
      }
    >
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

      <Group title={t("filters.projectType")}>
        <Toggles
          single
          values={projectTypeSchema.options}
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

      <Group title={t("filters.excludeTalentIds")}>
        <Select
          label={t("filters.excludeAdd")}
          placeholder=""
          searchPlaceholder={t("ask.anchorSearch")}
          clearLabel={t("card.close")}
          emptyLabel={t("ask.anchorEmpty")}
          value={null}
          items={meta.talents
            .filter((x) => !draft.excludeTalentIds.includes(x.id) && x.id !== (draft.anchorType === "talent" ? draft.anchorId : null))
            .map((x) => ({ value: x.id, label: x.name, detail: names.enumLabel("talentType", x.type) }))}
          onChange={(id) => set({ excludeTalentIds: [...draft.excludeTalentIds, id] })}
        />
        {draft.excludeTalentIds.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {draft.excludeTalentIds.map((id) => (
              <li key={id} className="inline-flex h-8 items-center gap-1 rounded-full bg-raised pr-1 pl-3 text-xs">
                {names.talent(id)}
                <button
                  type="button"
                  aria-label={t("filters.removeValue", { value: names.talent(id) })}
                  onClick={() => set({ excludeTalentIds: draft.excludeTalentIds.filter((x) => x !== id) })}
                  className="grid size-6 place-items-center rounded-full text-text-subtle hover:bg-line-strong hover:text-text"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Group>
    </Panel>
  );
}
