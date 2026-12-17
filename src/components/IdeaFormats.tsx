import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import { resolvedIdeaType, type IdeaFormat } from "@/shared/opportunity";
import { Button } from "./Button";

type Labels = { t: Translate; names: Names };

export function FormatEvidence({ format, t, names }: Labels & { format?: IdeaFormat }) {
  if (!format) return <p className="text-xs text-text-muted">{t("formats.fallback")}</p>;
  if (format.supporters) return <div className="space-y-1">
    {format.supporters.map(({ talentId, ...credit }) => <div key={talentId} className="text-xs">
      <span className="font-medium">{names.talent(talentId)}</span>
      <FormatEvidence format={{ type: format.type, ...credit }} t={t} names={names} />
    </div>)}
  </div>;
  const count = format.lineup ? "formats.lineups" : format.type === "video_series" ? "formats.series" : "formats.projects";
  return (
    <p className="text-xs leading-relaxed text-text-muted [overflow-wrap:anywhere]">
      {t(count, { n: format.count })} · {names.project(format.projectId)} · {names.enumLabel("role", format.role)} · {format.startDate.slice(0, 4)}
    </p>
  );
}

export function IdeaFormats({ formats, choose, t, names }: Labels & {
  formats: IdeaFormat[]; choose: (type: IdeaFormat["type"]) => void;
}) {
  const [selected, other] = formats;
  return (
    <div className="mt-3 grid gap-2 border-y border-line py-3">
      <div>
        <p className="text-sm font-medium">{t("formats.selected", {
          type: names.enumLabel("projectType", resolvedIdeaType(formats)),
        })}</p>
        <FormatEvidence format={selected} t={t} names={names} />
      </div>
      <details className="text-xs text-text-subtle">
        <summary className="cursor-pointer hover:text-text">{t("formats.why")}</summary>
        <p className="mt-1 leading-relaxed">{t(selected?.supporters ? "formats.groupRule" : "formats.rule")}</p>
      </details>
      {other && <div>
        <Button size="sm" className="mb-1" onClick={() => choose(other.type)}>
          {t("formats.try", { type: names.enumLabel("projectType", other.type) })}
        </Button>
        <FormatEvidence format={other} t={t} names={names} />
      </div>}
    </div>
  );
}
