import type { Translate } from "@/app/providers";
import type { Names } from "@/i18n/sentences";
import type { Capacity } from "@/shared/opportunity";
import type { Query } from "@/shared/query";

export function CapacityNote({ report, query, empty, t, names }: {
  report: Capacity; query: Query; empty: boolean; t: Translate; names: Names;
}) {
  const style = "mt-2 text-sm text-text-subtle";
  if (report.kind === "projects") {
    return <p className={style}>
      {!!report.incompatible && t("capacity.excluded", { n: report.incompatible })}{" "}
      {!!report.unknown && t("capacity.unlisted", { n: report.unknown })}
    </p>;
  }
  const format = (rows: typeof report.openings) => names.list(rows.map(({ role, count }) =>
    `${names.enumLabel("role", role)} × ${count}`));
  if (!report.openings.length) {
    if (empty && report.blocked) return null;
    return <p className={style}>{t(query.simultaneous ? "capacity.unconfirmed" : "capacity.unknown")}</p>;
  }
  return <div className={style}>
    <p>{t("capacity.openings", { roles: format(report.openings) })} ({t("card.seatsEstimated")}){" "}
      {query.resultType === "people" && !empty && t("capacity.individuals")}</p>
    {!!report.missing.length && <p>{t("capacity.missing", { roles: format(report.missing) })}</p>}
  </div>;
}
