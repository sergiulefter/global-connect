// Today's date for the API (docs/01-architecture/overview.md, Flow 2): the
// local date of the machine that runs the app. An endpoint reads it once per
// request and passes it on; the Engine never reads the clock itself.

const two = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` in local time. Not `toISOString`: that is the date in UTC, a day behind after midnight here. */
export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
