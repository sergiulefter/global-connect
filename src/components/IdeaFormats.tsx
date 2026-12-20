import type { Translate } from "@/app/providers";
import { formatLine } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import { resolvedIdeaType, type IdeaFormat } from "@/shared/opportunity";
import { Button } from "./Button";

type Labels = { t: Translate; names: Names };

/** The evidence for one format: one line per Talent of a fixed group, else one for the format. */
export function FormatEvidence({ format, names }: { names: Names; format?: IdeaFormat }) {
  return (
    <div className="grid gap-1 text-xs text-text-muted">
      {!format?.supporters && <p>{formatLine(format, names)}</p>}
      {format?.supporters?.map(({ talentId, ...credit }) => (
        <p key={talentId}><span className="font-medium text-text">{names.talent(talentId)}</span> {formatLine({ type: format.type, ...credit }, names)}</p>
      ))}
    </div>
  );
}

export function IdeaFormats({ formats, choose, t, names }: Labels & {
  formats: IdeaFormat[]; choose: (type: IdeaFormat["type"]) => void;
}) {
  const [selected, other] = formats;
  const typeName = (type: IdeaFormat["type"]) => names.enumLabel("projectType", type);
  return (
    <div className="mt-3 border-y border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-base font-medium">{t("formats.selected", { type: typeName(resolvedIdeaType(formats)).toLowerCase() })}</p>
        {other && <Button size="sm" onClick={() => choose(other.type)}>{t("formats.try", { type: typeName(other.type).toLowerCase() })}</Button>}
      </div>
      <p className="mt-1 text-xs text-pretty text-text-muted">{formatLine(selected, names)}</p>
      <details className="mt-1 text-xs text-text-subtle">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center hover:text-text lg:min-h-7">{t("formats.why")}</summary>
        <p className="leading-relaxed">{t(selected?.supporters ? "formats.groupRule" : "formats.rule")}</p>
        {formats.map((format) => (format.supporters || format === other) && <div key={format.type} className="mt-2">
          <p className="mb-1 font-medium">{typeName(format.type)}</p>
          <FormatEvidence format={format} names={names} />
        </div>)}
      </details>
    </div>
  );
}
