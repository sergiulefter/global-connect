// The same instant must give the Engine and the prompts the same day on
// local servers and on Cloudflare, even when their host time zones differ.
const bucharest = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Bucharest",
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function today(now: Date = new Date()): string {
  const parts = bucharest.formatToParts(now);
  const part = (type: "year" | "month" | "day") => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
