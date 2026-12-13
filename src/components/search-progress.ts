import type { Query, ResultType } from "@/shared/query";

export type SearchProgress = ResultType | "facts" | "search";

export function queryProgress(query: Query): SearchProgress {
  return query.intent === "facts" ? "facts" : query.resultType;
}

// A hint for the loading line only. Interpret supplies the actual Query.
export function searchProgress(question: string, current: Query | null): SearchProgress {
  const text = question.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ");
  if (/^(?:cine (?:a|au|s-a|s-au)|who (?:has|was|appeared|worked|played|participated))\b/.test(text)) return "facts";
  if (/^(?:cu cine|pe cine|cine|who|whom|caut oameni|find people)\b/.test(text)) return "people";
  if (/\b(?:proiect nou|proiecte noi|idee de proiect|new (?:project|show) ideas?|what new project)\b/.test(text)) return "ideas";
  if (/\b(?:a (?:aparut|participat|lucrat|fost)|appeared in|worked on)\b/.test(text)) return "search";

  const roProjects = /\b(?:ce|care sunt|caut|cauta|vreau|recomanda-mi|arata-mi|sugereaza-mi|propune-mi|da-mi) (?:\d+ |cateva )?(?:proiect(?:ul|e|ele)?|emisiune|emisiuni|serii video)\b/;
  const enProjects = /\b(?:which|what|find|suggest|recommend) (?:me )?(?:some |\d+ )?(?:existing |open )?(?:projects?|shows?|video series)\b/;
  const forTalent = /^(?:proiecte (?:potrivite )?pentru|projects for)\b/;
  const placement = /\b(?:unde (?:s-ar potrivi|[io]l? putem (?:pune|distribui))|where (?:would|could|can) .+ (?:fit|join))\b/;
  if (roProjects.test(text) || enProjects.test(text) || forTalent.test(text) || placement.test(text)) return "projects";
  if (/\b(?:grup|echipa|duo|trio|gazda si|pair|team|group|(?:doi|trei|2|3) oameni|(?:two|three|2|3) people)\b/.test(text)) return "groups";
  if (/\b(?:oameni|persoane|invitati|artisti|people|guests|artists)\b/.test(text)) return "people";
  if (current && /^(?:doar|numai|fara|only|just|without)\b/.test(text)) return queryProgress(current);
  return "search";
}
