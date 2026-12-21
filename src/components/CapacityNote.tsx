import type { Translate } from "@/app/providers";
import { countOf } from "@/i18n/cardText";
import type { Names } from "@/i18n/sentences";
import type { Capacity } from "@/shared/opportunity";
import type { Query } from "@/shared/query";

export function CapacityNote({ report, query, empty, t, names }: {
  report: Capacity; query: Query; empty: boolean; t: Translate; names: Names;
}) {
  const style = "mt-1 text-xs text-text-muted";
  if (report.kind === "projects") {
    return <p className={style}>
      {!!report.incompatible && t(report.incompatible === 1 ? "capacity.excludedOne" : "capacity.excluded", { n: countOf(report.incompatible, names) })}{" "}
      {!!report.unknown && t(report.unknown === 1 ? "capacity.unlistedOne" : "capacity.unlisted", { n: countOf(report.unknown, names) })}
    </p>;
  }
  // Nobody to place: the empty state says what to do.
  if (empty && !report.blocked) return null;
  const format = (rows: typeof report.openings) => names.list(rows.map(({ role, count }) =>
    `${count} × ${names.enumLabel("role", role).toLowerCase()}`));
  if (!report.openings.length) {
    if (empty && report.blocked) return null;
    return <p className={style}>{t(query.simultaneous ? "capacity.unconfirmed" : "capacity.unknown")}</p>;
  }
  return <div className={style}>
    <p>{t("capacity.openings", { roles: format(report.openings) })}{" "}
      {query.resultType === "people" && !empty && t("capacity.individuals")}</p>
    {!!report.missing.length && <p>{t("capacity.missing", { roles: format(report.missing) })}</p>}
  </div>;
}
