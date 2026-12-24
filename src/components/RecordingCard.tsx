import { formatDate } from "@/i18n/format";
import type { Recording } from "@/shared/opportunity";
import type { Labels } from "./condition-labels";

type Props = Pick<Labels, "names" | "t"> & { row: Recording; talentId?: string };

function contribution({ row, talentId, names, t }: Props) {
  if (!talentId) return;
  const name = names.talent(talentId);
  const credited = (entries: string[]) => entries.some(person => person === name || name.startsWith(person + " ("));
  const music = credited(row.music), lyrics = credited(row.lyrics);
  const writer = music && lyrics ? "recording.both" : music ? "recording.composer" :
    lyrics ? "recording.lyricist" : credited(row.writing) ? "recording.author" : null;
  const sang = row.performers.includes(talentId);
  if (writer) return [t(writer, { name }), t(sang ? "recording.sang" : "recording.noVocal")];
  const unknown = t("recording.unknownWriter", { name });
  return sang ? [t("recording.vocal", { name }), unknown] : [unknown, t("recording.noVocal")];
}

export function RecordingCard(props: Props) {
  const { row, names, t } = props;
  const summary = contribution(props);
  const fields = { performers: row.performers.map(names.talent), music: row.music, lyrics: row.lyrics, writing: row.writing };
  return <article className="mt-3 grid min-w-0 gap-3 wrap-anywhere border-t border-line py-3">
    {summary && <p className="text-sm text-pretty"><strong>{summary[0]}</strong> {summary[1]}</p>}
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="font-semibold">{names.title(row.projectId).short}</h3>
      <time className="text-xs text-text-subtle" dateTime={row.startDate}>{formatDate(row.startDate, names.lang)}</time>
    </div>
    <dl className="grid gap-2 text-sm">
      {(["performers", "music", "lyrics", "writing"] as const).map(field =>
        field === "writing" && !fields.writing.length ? null : <div key={field}>
          <dt className="text-xs text-text-muted">{t(`recording.${field}`)}</dt>
          <dd>{names.list(fields[field]) || t("recording.unknown")}</dd>
        </div>)}
    </dl>
    <div className="flex flex-wrap gap-3 text-xs text-text-muted">
      {row.sources.map(href => <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
        {t("history.source", { host: new URL(href).hostname.replace(/^www\./, "") })}
      </a>)}
    </div>
  </article>;
}
