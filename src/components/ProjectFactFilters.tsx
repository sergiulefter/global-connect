import { projectFactKind, type ProjectFactRequest, type TalentProjectRequest } from "@/shared/query";
import type { Labels } from "./condition-labels";
import { Select } from "./Select";
import { Switch } from "./Switch";
import { TextInput } from "./TextInput";

export function ProjectFactFilters({ request, change, t, names, meta }: Labels & {
  request: ProjectFactRequest;
  change: (value: ProjectFactRequest) => void;
}) {
  const { talentId, withTalentId, kind } = request;
  const set = (patch: Partial<TalentProjectRequest>) => {
    const base = request.kind === "recording" ? { kind: "projects" as const, talentId: talentId ?? "" } : request;
    change({ ...base, ...patch });
  };
  const tracks = meta.projects.filter(p => p.type === "song" || p.type === "music_video");
  const talents = meta.talents.map((r) => ({ value: r.id, label: r.name }));
  const common = { placeholder: "", searchPlaceholder: t("ask.anchorSearch"), clearLabel: t("results.clearAll"),
    emptyLabel: t("ask.anchorEmpty") };
  return (
    <div className="grid gap-4 border-t border-line py-5">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-xs text-text-subtle">{t("filters.resultType")}</legend>
        {[...projectFactKind.options, "recording" as const].map((value) => (
          <button type="button" key={value} aria-pressed={kind === value}
            className={`min-h-9 rounded-full px-3 text-xs ${kind === value ? "bg-text text-text-on-light" : "bg-raised text-text-muted"}`}
            onClick={() => value === "recording"
              ? change({ kind: value, talentId: talentId || undefined,
                projectId: tracks.find(p => p.id === request.projectId)?.id ?? "" })
              : value === "relationship" ? change({ talentId: talentId ?? "", withTalentId, kind: value })
              : set({ kind: value, guestOnly: value === "episodes" ? request.guestOnly : undefined,
                castOnly: value === "films" ? request.castOnly : undefined })}>
            {t(`credits.${value}`)}
          </button>
        ))}
      </fieldset>
      {kind === "recording" ? <>
        <Select {...common} label={t("recording.track")} value={request.projectId || null}
          items={tracks.map(p => ({ value: p.id, label: p.title }))} onChange={projectId => change({ ...request, projectId })} />
        <Select {...common} label={t("recording.focus")} value={talentId ?? null} items={talents}
          onChange={id => change({ ...request, talentId: id })} onClear={() => change({ ...request, talentId: undefined })} />
      </> : <>
        <Select {...common} label={t("credits.subject")} value={talentId || null}
          items={talents.filter((r) => r.value !== withTalentId)} onChange={(id) => set({ talentId: id })} />
        <Select {...common} label={t(kind === "relationship" ? "credits.second" : "credits.partner")}
          value={withTalentId ?? null} items={talents.filter((r) => r.value !== talentId)}
          onChange={(id) => set({ withTalentId: id })} onClear={() => set({ withTalentId: undefined })} />
        {kind !== "relationship" && <>
          <Select {...common} label={t("credits.scope")} value={request.projectId ?? null}
            items={meta.projects.map((p) => ({ value: p.id, label: p.title, detail: names.enumLabel("projectType", p.type) }))}
            onChange={(projectId) => set({ projectId })} onClear={() => set({ projectId: undefined })} />
          {kind === "episodes" && <Switch label={t("credits.guests")} checked={!!request.guestOnly}
            onChange={(value) => set({ guestOnly: value || undefined })} />}
          {kind === "films" && <Switch label={t("credits.castOnly")} checked={!!request.castOnly}
            onChange={(value) => set({ castOnly: value || undefined })} />}
          <div className="grid grid-cols-2 gap-2">
            {(["from", "to"] as const).map((field) => <TextInput key={field} type="date" label={t(`filters.${field}`)}
              value={request[field] ?? ""} onChange={(e) => set({ [field]: e.target.value || undefined })} />)}
          </div>
        </>}
        {request.from && request.to && request.from > request.to && <p role="alert" className="text-sm">{t("credits.badDates")}</p>}
      </>}
      <p className="text-xs text-text-subtle">{t(kind === "songs" ? "credits.recordings" : "history.recorded")}</p>
    </div>
  );
}
