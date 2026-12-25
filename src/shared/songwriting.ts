// A Talent's songwriting Skill cannot establish authorship of a recording.
// Interpret and Ask use the same distinction for the missing-credits notice.
export function asksForWritingCredits(question: string) {
  const text = question.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();

  // Past participation, including a second role after "sing ... or write it".
  // A prospective request ("who can write", "cine ar putea compune") and
  // a Skill lookup ("experiență în compoziție") have no such requirement.
  const otherText = /\b(?:scenari\w*|articol\w*|carte\w*|mesaj\w*|screenplay|script|article|book|message)\b/;
  if (otherText.test(text) && !/\b(?:versuri\w*|lyrics?|songwriting)\b/.test(text)) return false;
  if (/\b(?:a|au|am|cantat si|cantat sau) (?:mai |si |co |doar |chiar )*(?:scris|compus)\b(?! din)/.test(text)) return true;
  if (/\b(?:scris[ae]?|compus[ae]?) de\b/.test(text)) return true;
  if (/\b(?:wrote|written|composed)\b(?! of)/.test(text)) return true;
  if (/\b(?:sang|performed) (?:and|or) (?:co )?(?:write|compose)\b/.test(text)) return true;
  if (/\bdid(?:n t)?\b.*\b(?:write|compose)\b/.test(text)) return true;

  // Explicit attribution and short follow-ups on the current recording.
  return /\b(?:songwriting|composition|writing|lyricist|composer) credits?\b/.test(text) ||
    /\b(?:credited as|credits? for) (?:a |the )?(?:songwriter|writer|composer|lyricist|songwriting|composition|lyrics)\b/.test(text) ||
    /\b(?:composer|songwriter|lyricist|writer)s? (?:of|on)\b/.test(text) ||
    /\bwho (?:is|was|are|were) the (?:songwriter|composer|lyricist)s?\b/.test(text) ||
    /\b(?:compozitorul|compozitorii|textierul|textierii|autorul|autorii) (?:versurilor|piesei|melodiei)\b/.test(text) ||
    /\bcine (?:e|este|sunt|a fost) (?:compozitorul|compozitorii|textierul|textierii)\b/.test(text) ||
    /\b(?:cine a facut|cine semneaza|cui apartin|cine e creditat pentru) (?:versurile|textul piesei|compozitia)\b/.test(text) ||
    /^(?:(?:si|dar|and|what about|how about) )?(?:versurile|compozitia|textul piesei|(?:the )?lyrics|the composer|the songwriter|compozitorul|textierul)$/.test(text);
}
