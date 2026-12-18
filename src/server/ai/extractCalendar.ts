import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";
import { dateSchema } from "../../shared/enums";
import { readChange } from "../proposals/change";
import { shiftDay } from "../../shared/calendar";
import type { Draft } from "../proposals/store";
import { summaryOf } from "../proposals/summary";
import { plain } from "./interpretEvidence";
import { namedTalents } from "./interpretNames";

const months = [
  "ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie",
  "january february march april may june july august september october november december",
].map((s) => s.split(" "));

function day(text: string, today: string) {
  if (text === "today" || text === "azi" || text === "astazi") return today;
  if (text === "tomorrow" || text === "maine") return shiftDay(today, 1);
  if (dateSchema.safeParse(text).success) return text;
  const dm = /^(\d{1,2}) ([a-z]+) (\d{4})$/.exec(text);
  const md = /^([a-z]+) (\d{1,2}),? (\d{4})$/.exec(text);
  if (!dm && !md) return;
  const name = dm?.[2] ?? md![1];
  const month = Math.max(...months.map((m) => m.indexOf(name))) + 1;
  const iso = [dm?.[3] ?? md![3], String(month).padStart(2, "0"), (dm?.[1] ?? md![2]).padStart(2, "0")].join("-");
  return dateSchema.safeParse(iso).data;
}

// A complete affirmative return is narrower than the model's date-free
// removal. Resolve only literal days or intervals, without inferring a year.
export function datedRelease(text: string, language: Language, data: ActiveData, today: string, source: string): Draft[] | undefined {
  const match = /^(.+?) (?:e|este|va fi|is|will be) (?:(?:din nou|iar|now|once again) )?(?:disponibila?|libera?|available|free) (?:(?:din nou|iar|again) )?(?:(?:doar|numai|only) )?(?:(pe|on|intre|from|between|din) )?(.+)$/
    .exec(plain(text).replace(/[.!]$/, ""));
  if (!match || /[.!;?]/.test(match[3])) return;
  if (/^(?:again|din nou|iar)$/.test(match[3])) return;
  const talents = namedTalents(match[1], data);
  if (!talents.length) return;
  if (talents.length !== 1) return [];
  const parts = match[3].split(/ (?:si|and|to|through|pana la|[-–]) /);
  if (parts.length > 2) return [];
  const between = match[2] === "intre" || match[2] === "between";
  if (between !== / (?:si|and) /.test(match[3])) return [];
  if ((match[2] === "from" || match[2] === "din") && parts.length !== 2) return [];
  const from = day(parts[0], today);
  const to = parts[1] ? day(parts[1], today) : from;
  if (!from || !to || from > to) return [];
  return data.unavailability.flatMap((block) => {
    if (block.talentId !== talents[0].id) return [];
    const availableFrom = [today, block.startDate, from].sort().at(-1)!;
    const availableTo = to < block.endDate ? to : block.endDate;
    if (availableFrom > availableTo) return [];
    const full = availableFrom === block.startDate && availableTo === block.endDate;
    const change = readChange({ entity: "unavailability", recordId: block.id,
      ...(full ? { action: "remove" } : { action: "edit", after: { availableFrom, availableTo } }) }, data);
    return [{ ...change, source, reason: text.trim(), origin: "ai", summary: summaryOf(change, data, language) }];
  });
}
