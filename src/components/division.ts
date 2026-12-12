/*
  Division colours come from the theme, in the order of `divisions` from
  /api/meta (design-system.md). A seventh Division and later use text-subtle.
  No Division name is ever matched to a colour.
*/
export const DIVISION_COLOURS = 6;

export function divisionVar(index: number): string {
  return index >= 0 && index < DIVISION_COLOURS ? `var(--color-division-${index + 1})` : "var(--color-text-subtle)";
}

/** The resolved colour value, for code that mixes colours itself (Backdrop, Globe). */
export function divisionValue(index: number): string {
  const name = index >= 0 && index < DIVISION_COLOURS ? `--color-division-${index + 1}` : "--color-text-subtle";
  return themeValue(name);
}

export function themeValue(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
