import { releaseSchema, unavailabilityValuesSchema } from "./proposal";

export function shiftDay(day: string, offset: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

// Both the in-memory graph check and the SQL transaction use these fragments.
export function retainedPeriods(change: { before: unknown; after: unknown }) {
  const block = unavailabilityValuesSchema.parse(change.before);
  const { availableFrom, availableTo } = releaseSchema.parse(change.after);
  return [
    ...(block.startDate < availableFrom ? [{ ...block, endDate: shiftDay(availableFrom, -1) }] : []),
    ...(block.endDate > availableTo ? [{ ...block, startDate: shiftDay(availableTo, 1) }] : []),
  ];
}
