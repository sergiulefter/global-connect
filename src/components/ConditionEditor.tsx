import { experienceTests, fieldNames, type Condition, type Field, type HistoryFilter } from "@/shared/condition";
import { projectTypeSchema, roleSchema } from "@/shared/enums";
import { options, type Labels } from "./condition-labels";
import { TextInput } from "./TextInput";
import { Button } from "./Button";

export function Choice({ label, value, items, change }: {
  label: string; value?: string; items: [string, string][]; change: (v: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-text-muted">
      {label}
      <select className="h-11 w-full min-w-0 rounded-control bg-raised px-2 text-sm text-text [color-scheme:dark]"
        value={value ?? ""} onChange={(e) => change(e.target.value)}>
        {items.map(([v, name]) => <option value={v} key={v}>{name}</option>)}
      </select>
    </label>
  );
}

function Many<T extends string>({ label, values, active, onChange, name }: {
  label: string; values: T[]; active?: T[]; onChange: (next?: T[]) => void; name: (v: T) => string;
}) {
  return (
    <details className="text-xs text-text-muted">
      <summary className="cursor-pointer py-2">{label} {active?.map(name).join(", ")}</summary>
      <div className="grid gap-1">
        {values.map((v) => (
          <label key={v} className="flex min-h-8 items-center gap-2">
            <input type="checkbox" checked={active?.includes(v) ?? false} onChange={() => {
              const next = active?.includes(v) ? active.filter((x) => x !== v) : [...(active ?? []), v];
              onChange(next.length ? next : undefined);
            }} />
            {name(v)}
          </label>
        ))}
      </div>
    </details>
  );
}

function HistoryEditor({ h, update, labels }: {
  h: HistoryFilter; update: (patch: HistoryFilter) => void; labels: Labels;
}) {
  const { names, meta, t } = labels;
  const any: [string, string] = ["", t("history.any")];
  const role = (v: string) => names.enumLabel("role", v);
  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-xs text-text-subtle">{t("history.help")}</p>
      <Choice label={t("history.project")} value={h.projectId}
        items={[any, ...meta.projects.map((p): [string, string] => [p.id, p.title])]}
        change={(v) => update(v ? { projectId: v } : { projectId: undefined, scope: undefined })} />
      {h.projectId && <Choice label={t("history.scope")} value={h.scope ?? "tree"}
        items={(["tree", "self", "descendants"] as const).map((k) => [k, t(`history.${k}`)])}
        change={(scope) => update({ scope: scope as HistoryFilter["scope"] })} />}
      {(meta.brands.length > 0 || h.brandId) && <Choice label={t("history.brand")} value={h.brandId}
        items={[any, ...meta.brands.map((b): [string, string] => [b.id, b.name])]}
        change={(v) => update({ brandId: v || undefined })} />}
      <Many label={t("filters.projectType")} values={projectTypeSchema.options} active={h.types}
        name={(v) => names.enumLabel("projectType", v)} onChange={(types) => update({ types })} />
      <Many label={t("history.role")} values={roleSchema.options} active={h.roles} name={role} onChange={(roles) => update({ roles })} />
      <Choice label={t("history.with")} value={h.withTalentId} items={[any, ...options("talentId", labels)]}
        change={(v) => update(v ? { withTalentId: v, countBy: undefined } : { withTalentId: undefined, withRoles: undefined })} />
      {h.withTalentId && <Many label={t("history.theirRole")} values={roleSchema.options} active={h.withRoles}
        name={role} onChange={(withRoles) => update({ withRoles })} />}
      <Choice label={t("history.link")} value={h.link} change={(v) => update({ countBy: undefined, link: (v || undefined) as HistoryFilter["link"] })}
        items={[any, ["direct", t("history.direct")], ["lineup", t("history.lineup")]]} />
      {h.link === "direct" && !h.withTalentId && <Choice label={t("history.countBy")} value={h.countBy ?? "projects"}
        change={(v) => update({ countBy: v === "collaborators" ? v : undefined })}
        items={[["projects", t("history.sharedProjects")], ["collaborators", t("history.partners")]]} />}
      <Choice label={t("history.status")} value={h.status} change={(v) => update({ status: (v || undefined) as HistoryFilter["status"] })}
        items={[any, ["active", t("enum.projectStatus.active")], ["finished", t("enum.projectStatus.finished")]]} />
      {(["from", "to"] as const).map((k) =>
        <TextInput key={k} label={t(`filters.${k}`)} type="date" value={h[k] ?? ""}
          onChange={(e) => update({ [k]: e.target.value || undefined })} />)}
      {(["min", "max"] as const).map((k) =>
        <TextInput key={k} label={t(h.countBy ? `partners.${k}` : `history.${k}`)} type="number" min={0} step={1} value={h[k] ?? ""}
          onChange={(e) => update({ [k]: e.target.value === "" ? undefined : e.target.valueAsNumber })} />)}
    </div>
  );
}

export function ConditionEditor({ node, change, labels, depth = 1, section = "history" }: {
  node: Condition | null; change: (node: Condition | null) => void; labels: Labels; depth?: number; section?: "history" | "groupRules" | "positions";
}) {
  const { t } = labels;
  const leaf = (field: Field): Condition => ({ field, value: options(field, labels)[0]?.[0] ?? "" });
  const children = node && ("and" in node ? node.and : "or" in node ? node.or : null);
  const replace = (list: Condition[]) => change(!list.length ? null : node && "or" in node ? { or: list } : {
    and: list, ...(node && "and" in node && node.sameProject && experienceTests({ and: list }).length > 1 && { sameProject: true }),
  });
  const append = (c: Condition) => children ? replace([...children, c]) : change(node ? { and: [node, c] } : c);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 border-l border-line-strong pl-2">
      {node && "field" in node && <>
        <Choice label={t("history.criterion")} value={node.field} items={fieldNames.map((k) => [k, t(`filters.${k}`)])}
          change={(v) => change(leaf(v as Field))} />
        <Choice label={t(`filters.${node.field}`)} value={node.value} items={options(node.field, labels)} change={(value) => change({ ...node, value })} />
      </>}
      {node && "history" in node && <HistoryEditor labels={labels} h={node.history}
        update={(patch) => change({ history: { ...node.history, ...patch } })} />}
      {node && "not" in node && <>
        <Button size="sm" onClick={() => change(node.not)} aria-pressed>{t("history.not")} ×</Button>
        <ConditionEditor labels={labels} node={node.not} depth={depth + 1} change={(next) => change(next && { not: next })} />
      </>}
      {node && children && <>
        <Choice label={t("history.group")} items={[["and", t("history.and")], ["or", t("history.or")]]}
          value={"and" in node ? "and" : "or"} change={(v) => change(v === "and" ? { and: children } : { or: children })} />
        {"and" in node && experienceTests(node).length > 1 &&
          <Choice label={t("history.projects")} value={node.sameProject ? "same" : "auto"}
            items={[["auto", t("history.separate")], ["same", t("history.same")]]}
            change={(v) => change(v === "same" ? { and: children, sameProject: true } : { and: children })} />}
        {children.map((child, i) => <ConditionEditor key={i} node={child} labels={labels} depth={depth + 1}
          change={(next) => replace(children.flatMap((c, j) => i !== j ? [c] : next ? [next] : []))} />)}
      </>}
      <div className="flex flex-wrap gap-2">
        {depth < 6 && <>
          <Button size="sm" onClick={() => append(leaf("skillIds"))}>{t(`${section}.add`)}</Button>
          <Button size="sm" onClick={() => append({ history: {} })}>{t(`${section}.addHistory`)}</Button>
          {node && !("not" in node) && <Button size="sm" onClick={() => change({ not: node })}>{t("history.not")}</Button>}
        </>}
        {node && <Button variant="ghost" size="sm" onClick={() => change(null)}>{t("history.remove")}</Button>}
      </div>
    </div>
  );
}
