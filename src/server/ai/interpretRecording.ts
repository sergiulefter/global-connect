import type { ActiveData } from "../../shared/activeData";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { hasWords, plain, wordPattern } from "./interpretEvidence";
import { talentMentions } from "./interpretNames";

const words = (s: string) => plain(s).replace(/[^a-z0-9]+/g, " ").trim();

// A title and the named subject must be independently grounded, even when
// the model gives a valid but incomplete performance lookup or a refusal.
function recordingTitle(question: string, data: ActiveData, current?: Query) {
  const text = words(question);
  const projects = data.projects.filter(p => p.type === "song" || p.type === "music_video");
  const names = new Set(data.talents.map(t => plain(t.name)));
  const matches = projects.flatMap(p => {
    const parts = p.title.split(/\s+[·–|-]\s+/);
    const creditFirst = parts[0].includes(" x ") || p.title.includes(" · ") || names.has(plain(parts[0]));
    const title = words(((creditFirst && parts[1]) || parts[0]).replace(/\s*\([^)]*\)/g, ""));
    return title && hasWords(text, title) ? [{ id: p.id, title }] : [];
  });
  const previous = current?.projectFacts;
  const followUp = /^(?:(?:si|dar|and|what about|how about) )?(?:(?:the )?(?:lyrics|composer|songwriter)|versurile|compozitorul|compozitia|textul piesei|cine (?:a scris|a compus)(?: o| piesa| versurile)?|who (?:wrote|composed) (?:it|the lyrics)|did (?:she|he) (?:write|compose) it(?: too)?)$/.test(text);
  const singleHistory = current?.intent === "facts" && current.condition && "history" in current.condition
    ? current.condition.history.projectId : undefined;
  const priorId = previous?.projectId ?? singleHistory;
  if (!matches.length && followUp && priorId && !previous?.withTalentId &&
      projects.some(p => p.id === priorId)) {
    matches.push({ id: priorId, title: "" });
  }
  if (matches.length !== 1) return;
  const [{ id, title }] = matches;
  return { id, rest: title ? text.replace(wordPattern(title), "TITLE") : text };
}

// Production of a named song is an existing Role even on a music video
// record. Only correct whole questions that explicitly identify the audio.
export function audioCredits(question: string, data: ActiveData) {
  if (!/produs|produced/i.test(question)) return;
  const track = recordingTitle(question, data);
  if (!track) return;
  const both = /^(?:cine a regizat (?:videoclipul )?TITLE si (?:cine )?a produs piesa|who directed (?:the video for )?TITLE and (?:who )?produced the song)$/.test(track.rest);
  if (!both && !/^(?:cine a produs (?:piesa|melodia) TITLE|who produced the (?:song|track) TITLE)$/.test(track.rest)) return;
  return fillQueryDefaults({ intent: "facts", condition: { history: {
    projectId: track.id, roles: both ? ["director", "producer"] : ["producer"],
  } } });
}

export function recordingQuery(question: string, data: ActiveData, current?: Query) {
  const track = recordingTitle(question, data, current);
  if (!track) return;
  const { id, rest } = track;
  const previous = current?.projectFacts;
  if (/\b(?:19\d\d|20\d\d|inainte|dupa|before|after|recomanda\w*|recommend\w*|caut|find|produc\w*|produs\w*|regi[az]\w*|direct\w*|scenari\w*|script|podcast|campaign|campanie)\b/.test(rest)) return;
  // Don't treat a short title like "Up" as a longer, unknown work.
  if (/\b(?:and|si|sau|or) TITLE$/.test(rest) ||
      /\bTITLE (?:and|si|sau|or) (?!a |did |write |compose |sing |perform |versurile\b|the lyrics\b)/.test(rest) ||
      /\bTITLE (?!and |si |sau |or |de |by |a |was |is |lyrics\b|music\b)/.test(rest)) return;
  const subjects = [...talentMentions(rest, data).ids];
  if (subjects.length > 1) return;
  const pronoun = /\b(?:she|he|ea|el)\b/.test(rest);
  const talentId = subjects[0] ?? (pronoun ? previous?.talentId : undefined);
  if (!talentId && (pronoun || !/\b(?:who|cine|cui|lyrics|credits?|versurile|compozitia|compozitorul|textierul|autorul)\b/.test(rest))) return;
  return fillQueryDefaults({ intent: "facts", projectFacts: { kind: "recording", projectId: id, ...(talentId && { talentId }) } });
}
