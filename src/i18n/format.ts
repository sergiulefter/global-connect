import type { Lang } from "./messages";

// Dataset dates are YYYY-MM-DD; reading them as UTC keeps the day from
// shifting in time zones west of Greenwich.
export function formatDate(isoDate: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${isoDate.slice(0, 10)}T00:00:00Z`),
  );
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(lang).format(value);
}

// Money is a whole number in euro (data-model.md), shown with the euro sign
// (i18n.md); the Romanian locale would otherwise print "EUR".
export function formatMoney(value: number, lang: Lang): string {
  return new Intl.NumberFormat(lang, {
    style: "currency",
    currency: "EUR",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(value);
}

// Reach is shortened: 850K, 1.2M. Intl's compact notation is not used
// because in Romanian it gives "1,2 mil.", not the short form the docs ask for.
export function formatReach(value: number, lang: Lang, precision?: number): string {
  const short = (n: number) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: precision ?? (n >= 100 ? 0 : 1) }).format(n);
  if (value < 1_000) return formatNumber(value, lang);
  const scale = 10 ** (precision ?? 1);
  const thousands = Math.round(value / (1000 / scale)) / scale;
  if (thousands < 1_000) return `${short(thousands)}K`;
  return `${short(Math.round(value / (1_000_000 / scale)) / scale)}M`;
}
