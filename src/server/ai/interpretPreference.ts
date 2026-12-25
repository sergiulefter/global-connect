import type { ConnectionPreference } from "../../shared/query";
import { plain } from "./interpretEvidence";

// A rejection of new partners is an eligibility rule, even with "prefer".
// Require a complete clause so a qualifier like "for this tour only" survives.
export function previousOnly(question: string) {
  const text = plain(question).replace(/[.!?]+$/, "");
  const rule = /\b(?:nu (?:vreau|prefer) (?:colaboratori|parteneri) noi|(?:i |we )?(?:don't|dont|do not) (?:want|prefer) new (?:collaborators|partners))$/.exec(text);
  if (rule) return rule.index === 0 ? "standalone" : "clause";
}

// These markers explicitly change ranking. A reference to previous work
// or a mutual collaborator without a marker can be a hard requirement.
const preferenceVerb = /^(?:(?:(?:i|we|as) )?prefer(?:a|am)?|prioriti[sz](?:e(?:aza)?|ing)|favou?r(?:ing)?|favoriz(?:eaza|and)|preferably|de preferat|pune accent pe|use|foloseste|switch to|treci pe|revino la) /;
const asPreference = /,? (?:ca preferinta|de preferinta|as a preference)$/;
const balanced = /^(?:(?:trateaza|considera) (?:in mod )?egal (?:legaturile|conexiunile|colaborarile) directe si indirecte|(?:treat|weight) direct and indirect (?:links|connections|collaborations) equally)$/;

function preferenceFor(clause: string, explicitOnly = false): ConnectionPreference | undefined {
  const text = plain(clause).replace(/^(?:acum|now),? /, "").replace(/,? instead$/, "");
  if (balanced.test(text)) return "balanced";
  const choice = text.replace(preferenceVerb, "").replace(asPreference, "");
  const explicit = choice !== text;
  if (explicitOnly && !explicit) return;
  const value = choice.replace(/^(?:modul? |the )/, "").replace(/ mode$/, "");
  if (/^(?:discovery|descoperire)$/.test(value)) return "discovery";
  if (/^(?:proven chemistry|chimi[ea] (?:demonstrata|dovedita|confirmata))$/.test(value)) return "proven";
  if (/^(?:balanced connections|legaturi echilibrate|conexiuni echilibrate)$/.test(value)) return "balanced";
  // "Balanced" on its own can also be an audience goal.
  if (/\b(?:modul?|mode)\b/.test(choice)) {
    if (/^(?:balanced|echilibrat)$/.test(value)) return "balanced";
    if (/^(?:automatic|automat)$/.test(value)) return "auto";
  }

  if (!explicit) return;
  if (/^(?:colaborari(?:le)? noi|combinatii noi|parteneri noi|(?:printr-un |un )?colaborator comun)$/.test(value) ||
      /^(?:new (?:collaborators|collaborations|partners)|(?:(?:through|via) )?(?:a )?(?:shared|common|mutual) collaborator)$/.test(value)) return "discovery";
  if (/^(?:(?:previous|past) collaborators|(?:(?:previous|past) )?direct collaborations|people who have worked together before)$/.test(value) ||
      /^(?:colaborari(?:le)? (?:directe(?: anterioare)?|anterioare(?: directe)?|deja testate)|(?:parteneri|pe cineva) cu care a mai lucrat|oameni care au mai lucrat impreuna)$/.test(value)) return "proven";
}

/** Keep original spelling in the question sent to Interpret, including names and dates. */
export function splitPreference(question: string) {
  const text = question.trim().replace(/[.!?]+$/, "").trim();
  const only = preferenceFor(text);
  if (only) return { preference: only, question: "" };
  for (const boundary of text.matchAll(/[,;.!?]+\s*|\s+(?:and|și|si|but|dar)\s+/giu)) {
    const before = text.slice(0, boundary.index).trim();
    const after = text.slice(boundary.index + boundary[0].length).trim();
    const first = preferenceFor(before);
    if (first) return { preference: first, question: after };
    const last = preferenceFor(after);
    if (last) return { preference: last, question: before };

    // A preference can sit between the Anchor and a hard filter. Keep
    // both sides, including the separator before the remaining filter.
    const middle = /^([^,;.!?]+)([,;.!?]+\s*.+)$/.exec(after);
    if (middle && /^[,;.!?]/.test(boundary[0])) {
      const preference = preferenceFor(middle[1], true);
      if (preference) return { preference, question: before + middle[2] };
    }
  }
  const chemistry = /\s+(?:cu|with)\s+(?:chimie\s+(?:demonstrat[ăa]|dovedit[ăa]|confirmat[ăa])|proven\s+chemistry)$/iu.exec(text);
  if (chemistry) {
    const before = text.slice(0, chemistry.index);
    if (!/\b(?:doar|numai|obligatoriu|nu|only|must|not|never|don't|dont)\b/.test(plain(before))) {
      return { preference: "proven" as const, question: before };
    }
  }
  // An unpunctuated tail must have its own preference marker. Test whole
  // phrases so "through a mutual collaborator, as a preference" works too.
  for (const space of text.matchAll(/\s+/g)) {
    const preference = preferenceFor(text.slice(space.index), true);
    if (!preference) continue;
    const before = text.slice(0, space.index);
    if (/\b(?:nu|don't|dont|not|never|only|doar|numai|must|obligatoriu)$/.test(plain(before))) break;
    return { preference, question: before };
  }
  return { question };
}
