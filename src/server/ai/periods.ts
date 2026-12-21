// The period table of the prompts (docs/01-architecture/ai.md, "What every
// prompt must contain"): the model copies a date from it and never
// calculates one. Whole numbers only, no Date in local time: a date here is
// a calendar day, the same in every time zone.

export type Period = { name: string; start: string; end: string };

const two = (n: number) => String(n).padStart(2, "0");
const iso = (year: number, month: number, day: number) => `${year}-${two(month)}-${two(day)}`;

/** The number of days of a month, `month` from 1 to 12. */
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The month `count` months after the given one. */
function monthAfter(year: number, month: number, count: number): [year: number, month: number] {
  const index = year * 12 + (month - 1) + count;
  return [Math.floor(index / 12), (index % 12) + 1];
}

/**
 * @param today `YYYY-MM-DD`.
 * @returns this month, next month, next 2 months, next 3 months, this year, next year, in this order.
 */
export function periodTable(today: string): Period[] {
  const [year, month, day] = today.split("-").map(Number);
  const wholeMonth = (name: string, [y, m]: [number, number]): Period => ({
    name,
    start: iso(y, m, 1),
    end: iso(y, m, daysIn(y, m)),
  });
  // From today to the same day some months later; the last day of that month when it has no such day.
  const fromToday = (name: string, months: number): Period => {
    const [y, m] = monthAfter(year, month, months);
    return { name, start: today, end: iso(y, m, Math.min(day, daysIn(y, m))) };
  };
  const wholeYear = (name: string, y: number): Period => ({ name, start: iso(y, 1, 1), end: iso(y, 12, 31) });

  return [
    wholeMonth("this month", [year, month]),
    wholeMonth("next month", monthAfter(year, month, 1)),
    fromToday("next 2 months", 2),
    fromToday("next 3 months", 3),
    wholeYear("this year", year),
    wholeYear("next year", year + 1),
  ];
}

export type MonthPeriods = { name: string; next: Omit<Period, "name">; last: Omit<Period, "name"> };

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

/**
 * Each calendar month with its next occurrence, for casting, and its most
 * recent one, for questions about the past. Both are this month for the
 * current month.
 */
export function monthTable(today: string): MonthPeriods[] {
  const [year, month] = today.split("-").map(Number);
  const whole = (y: number, m: number) => ({ start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) });
  return MONTHS.map((name, i) => ({
    name,
    next: whole(i + 1 >= month ? year : year + 1, i + 1),
    last: whole(i + 1 <= month ? year : year - 1, i + 1),
  }));
}
