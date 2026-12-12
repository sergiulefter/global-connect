import { clamp } from "./globe-map";
import { createNames } from "./globe-names";

type Entry = { alpha: number; shown: boolean };

export function createVisibility() {
  const names = createNames();
  let previous = new Map<string, Entry>();
  let current = new Map<string, Entry>();
  let step = 1;
  let moving = false;
  let first = true;

  function begin(dt: number, reduced: boolean) {
    // A long idle interval before the first input isn't part of a fade.
    step = first || reduced ? 1 : clamp(dt, 0, 1 / 30) / 0.16;
    names.begin(dt, first || reduced);
    moving = false;
  }

  function show(id: string, shown: boolean, immediate = false) {
    const prior = previous.get(id);
    if (!shown && !prior) return 0;
    const target = shown ? 1 : 0;
    const alpha = immediate ? target : clamp((prior?.alpha ?? 0) + (shown ? step : -step), 0, 1);
    if (alpha !== target) moving = true;
    if (alpha > 0) current.set(id, { alpha, shown });
    return alpha;
  }

  function finish() {
    // Discard entries outside the viewport or promoted to ranked Opportunities.
    previous.clear();
    [previous, current] = [current, previous];
    first = false;
    return moving || names.moving();
  }

  return { names, begin, show, finish, get: (id: string) => previous.get(id) };
}

export type Visibility = ReturnType<typeof createVisibility>;
