import type { ConnectionPreference } from "../../shared/query";
import { plain } from "./interpretEvidence";

// Recognise the actual control names. "Balanced" on its own can also be
// an audience goal, so require a mode or an explicit mention of connections.
function preferenceFor(clause: string): ConnectionPreference | undefined {
  const text = plain(clause);
  const choice = text.replace(/^(?:(?:i |as )?prefera?|prioriti[sz]e(?:aza)?|favou?r|preferably|de preferat|use|foloseste|switch to|treci pe|revino la|pune accent pe) /, "");
  const value = choice.replace(/^(?:modul? |the )/, "").replace(/ mode$/, "");
  if (/^(?:discovery|descoperire)$/.test(value)) return "discovery";
  if (/^(?:proven chemistry|chimi[ea] (?:demonstrata|dovedita|confirmata))$/.test(value)) return "proven";
  if (/^(?:balanced connections|legaturi echilibrate|conexiuni echilibrate)$/.test(value)) return "balanced";
  if (/\b(?:modul?|mode)\b/.test(choice)) {
    if (/^(?:balanced|echilibrat)$/.test(value)) return "balanced";
    if (/^(?:automatic|automat)$/.test(value)) return "auto";
  }

  // Descriptions of past work can be hard filters. Only take them out
  // of the casting request when the user explicitly states a preference.
  if (text === choice) return;
  if (/^(?:colaborari noi|combinatii noi|parteneri noi|(?:un )?colaborator comun)$/.test(value) ||
      /^(?:new (?:collaborators|collaborations|partners)|(?:a )?(?:shared|common) collaborator)$/.test(value)) return "discovery";
  if (/^(?:(?:previous|past) collaborators|direct collaborations|people who have worked together before)$/.test(value) ||
      /^(?:colaborari (?:directe|anterioare|deja testate)|(?:parteneri|pe cineva) cu care a mai lucrat|oameni care au mai lucrat impreuna)$/.test(value)) return "proven";
}

/** Keep original spelling in the question sent to Interpret, including names and dates. */
export function splitPreference(question: string) {
  const text = question.trim().replace(/[.!?]+$/, "").trim();
  const only = preferenceFor(text.replace(/^(?:acum|now),?\s+/i, ""));
  if (only) return { preference: only, question: "" };
  for (const boundary of text.matchAll(/[,;.!?]+\s*|\s+(?:and|și|si|but|dar)\s+/giu)) {
    const before = text.slice(0, boundary.index).trim();
    const after = text.slice(boundary.index + boundary[0].length).trim();
    const first = preferenceFor(before);
    if (first) return { preference: first, question: after };
    const last = preferenceFor(after);
    if (last) return { preference: last, question: before };
  }
  const chemistry = /\s+(?:cu|with)\s+(?:chimie\s+(?:demonstrat[ăa]|dovedit[ăa]|confirmat[ăa])|proven\s+chemistry)$/iu.exec(text);
  if (chemistry) {
    const before = text.slice(0, chemistry.index);
    if (!/\b(?:doar|numai|obligatoriu|nu|only|must|not)\b/.test(plain(before))) {
      return { preference: "proven" as const, question: before };
    }
  }
  // An explicit preference verb also works after the brief without a comma.
  const tail = /\s+(?=(?:(?:i |a[șs] )?prefer[ăa]?|prioriti[sz]e(?:az[ăa])?|preferably|de preferat)\s)/iu.exec(text);
  if (tail) {
    const preference = preferenceFor(text.slice(tail.index));
    const before = text.slice(0, tail.index);
    if (preference && !/\b(?:nu|don't|dont|not|never)$/i.test(before)) return { preference, question: before };
  }
  return { question };
}
