import { asksForAnother, creativeDirectionOnly, directions } from "../../shared/pitchConstraints";
import type { ActiveData } from "../../shared/activeData";
import type { Pitch, PitchBody } from "../../shared/api";
import { ideaPlatformNames } from "./pitchPlatforms";
import { pitchWords } from "./pitchWords";
import { games, alternatives } from "./pitchGames";

export function fixedVideo({ opportunity, query }: PitchBody) {
  return opportunity.ideaType === "video_series" && query.additionalTalentIds.length > 0;
}

const stage = (m: { name: string }) => m.name.split(" (")[0];

// Rewording a distinctive interaction is still the same idea. Look for
// two signals in the action, never just a shared platform, genre or cast.
function premise(text: string) {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/bantui|haunt|horror|abandon/.test(s) && /obstacol|obstacle|traseu|coloana sonora|soundtrack/.test(s)) return "course";
  if (/tastatur|keyboard|controller/.test(s) && /preia|schimb|takes? over|swap/.test(s)) return "switch";
  if (/casti|casca|earpiece|headset|in ear/.test(s) && /dict|sopt|repet|whisper|feed|repeat/.test(s)) return "earpiece";
  if (/\bcurs[ae]|\brac(?:e|ing)/.test(s) && /ultim|last|finish|sosire/.test(s)) return "lose";
  if (/reclam|complaint/.test(s) && /suna|apel|telefon|call|phone/.test(s)) return "complaint";
  if (/separat|alibi/.test(s) && /intarzi|taxi|excuse|scuz/.test(s)) return "alibi";
  if (/dubl|dub/.test(s) && /reacti|clip|mut/.test(s)) return "dub";
  if (/intarzi|\blate\b/.test(s) && /scuz|excuse/.test(s)) return "excuse";
  if (/predict|prezi|anticip|bilet|note/.test(s) && /replic|cuvant|phrase|say|word/.test(s)) return "prediction";
  if (/reluare|replay|inregistrarea (?:unui joc|unui meci|meci)/.test(s) && /sunet|audio|ordin|order|voice/.test(s)) return "replay";
  if (/sincer|sarcast/.test(s) && /imag|picture|audio/.test(s)) return "blind";
  if (/versur|lyrics|\blines/.test(s) && /gluma|joke/.test(s)) return "lyrics";
}

type Revision = NonNullable<PitchBody["revise"]>;

function editOnly(request: string) {
  return /^(?:mai amuzant[ăa]?|mai scurt[ăa]?|funnier|make it funnier|shorter)[.!]?$/i.test(request.trim()) ||
    (creativeDirectionOnly(request) && !directions(request).some(d => d.kind === "feature"));
}

// Allow a short edit to omit details. Reject a clear switch to a different
// game, or a request for another idea that only rephrases the last one.
export function videoRevisionProblem(next: Pitch, { idea, request }: Revision) {
  const performance = /(?<!\p{L})(?:rap|raps|rapping|trap music|muzic[ăa] trap|freestyle|soundtrack|coloan[ăa] sonor[ăa]|c[âa]nt[ăa]|sings?|singing)(?!\p{L})/iu;
  if (editOnly(request) && !asksForAnother(request) && !performance.test(idea.text) && performance.test(next.text)) {
    return "Keep the original action. Do not add a rap, song or soundtrack for a tone, length or platform edit.";
  }
  const prior = premise(idea.text);
  const current = premise(next.text);
  if (!prior || !current) return;
  if (asksForAnother(request) && current === prior) return "Change the game itself, including the objective and reveal.";
  if (editOnly(request) && current !== prior) return "Keep the original game and each person's part. Apply only the requested edit.";
}

function interaction({ opportunity, revise, query, language }: PitchBody, data: ActiveData, today: string) {
  if (revise && !asksForAnother(revise.request)) {
    return "Keep the exact premise, roles and reveal unless explicitly changed by the team." +
      (editOnly(revise.request) ? " Edit the existing sentences in place. For humour, sharpen a reaction to the same evidence. Do not add a new activity or a performance." : "");
  }
  if ((query.ideaConstraints ?? []).some(c => c.kind === "feature" || c.kind === "note")) return "";
  const { members, connectionPaths } = opportunity;
  const skilled = (id: string, skill: string) => data.talentSkills.some(c => c.talentId === id && c.skillId === skill);
  // Hold a brief steady for the life of its cache entry, rotate it
  // with the dated facts and choose anew on an explicit revision.
  let hash = 2166136261;
  for (const c of opportunity.id + today + (revise?.idea.title ?? "")) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  const gamers = members.filter(m => skilled(m.id, "skl_gaming_content"));
  const guest = members.find(m => !gamers.includes(m));
  // A shared collaborator can introduce an unexpected third voice.
  const link = guest && gamers.find(m => connectionPaths.some(p => p.distance === 1 &&
    [p.fromId, p.toId].includes(m.id) && [p.fromId, p.toId].includes(guest.id)));
  const listener = gamers.find(m => m !== link);
  if (!revise && gamers.length === 2 && guest && link && listener) {
    const [guestName, player, other] = [guest, link, listener].map(stage);
    if (hash % 2) {
      return language === "ro"
        ? `${player} și ${other} joacă online. La jumătatea meciului ${guestName} preia tastatura lui ${player} pe ascuns, dar vocea rămâne aceeași. ${other} îi cere lui ${player} să bată din palme în fața camerei. Cum de se mișcă personajul chiar atunci?`
        : `${guestName} secretly takes over the keyboard halfway through an online game while ${player} keeps talking. ${other} asks ${player} to clap on camera. How is the character still moving?`;
    }
    return language === "ro"
      ? `În timpul unui meci online cu ${other}, ${player} repetă tot ce îi dictează ${guestName} în cască. ${other} bănuiește că îi suflă cineva și îl ia la întrebări, din ce în ce mai repede. Din grabă, ${player} repetă până și „Stai puțin, să mă gândesc ce să-i zici!”. Păstrează ultima replică exact așa.`
      : `${player} plays online with ${other} while secretly repeating every word ${guestName} feeds through an earpiece. ${other} hears only ${player} and fires questions so fast the player repeats a private aside. End with ${player} saying the exact line “Hang on, let me think what you should tell them!”`;
  }
  const options: (keyof typeof games)[] = ["prediction", "excuse"];
  if (members.some(m => skilled(m.id, "skl_improvisation") || skilled(m.id, "skl_hosting"))) options.push("complaint");
  if (members.some(m => skilled(m.id, "skl_acting") || skilled(m.id, "skl_voice_acting"))) options.push("blind");
  if (gamers.length) options.push("replay", "lose");
  const writer = members.find(m => skilled(m.id, "skl_songwriting"));
  if (!query.nonMusic && writer) options.push("lyrics");
  if (members.length === 3) options.push("alibi", "dub");
  const prior = revise && premise(revise.idea.text);
  const choices = options.filter(key => key !== prior);
  const selected = choices[hash % choices.length];
  // Give the instigator and the other players different decisions.
  // Choose the specialist for a task only when the game needs that skill.
  const first = (selected === "lyrics" ? writer :
    selected === "replay" ? gamers[0] : undefined) ?? members[(hash >>> 12) % members.length];
  const [a, b, c] = [first, ...members.filter(m => m !== first)].map(stage);
  const roles: Record<keyof typeof games, string[]> = {
    prediction: [`writes the target phrase in secret and sets a trap for ${b}`, "says the phrase by accident", "reveals the note"],
    complaint: ["makes the call", "must answer seriously", "secretly chooses the complaint"],
    excuse: ["makes the excuse", "demands proof", "spots the flaw"],
    blind: ["records both takes", "guesses by ear", "chooses the images and reveals them"],
    replay: [`denies giving the order until we hear ${a} saying it`, `trusted ${a} and wants proof`, "plays the decisive audio"],
    lose: ["brakes", "reverses", "reveals the identical instructions"],
    alibi: ["gives the first account", "contradicts it", "questions both separately"],
    dub: ["films the silent reaction", "dubs one version", "dubs the rival version"],
    lyrics: ["writes both lines", "defends the joke", "chooses the chorus"],
  };
  const parts = [a, b, c].filter(Boolean).map((name, i) => name + " " + roles[selected][i]).join(". ");
  const variants = alternatives[selected];
  const rule = variants && (hash >>> 8) % 2 ? variants : games[selected];
  return parts + ".\n" + rule[language];
}

export function videoBrief(body: PitchBody, data: ActiveData, today: string) {
  const { query, opportunity, language } = body;
  const w = pitchWords(data, language);
  const name = (id: string) => stage(w.talent(id));
  const direct = opportunity.connectionPaths.filter(path => path.distance === 1);
  const cast = opportunity.members.map(({ id }) => {
    const t = w.talent(id);
    const skills = data.talentSkills.filter(c => c.talentId === id).map(c => w.skill(c.skillId));
    const manner = [w.word("gender", t.gender ?? null), w.word("energyType", t.energyType), w.word("communicationStyle", t.communicationStyle)];
    return name(id) + " — " + w.listed([...manner, ...skills]);
  });
  const links = direct.map(p => name(p.fromId) + " + " + name(p.toId));
  const platforms = ideaPlatformNames(body, data);
  return [
    "Language to write in: " + (language === "ro" ? "Romanian" : "English"),
    "Today: " + today,
    (body.revise && !asksForAnother(body.revise.request) ? "Revise this episode." : "NEW CONCEPT ONLY. One episode of a new video series.") +
      " Goal: " + w.word("goal", query.goal),
    "Use this exact cast. Include each full stage name in the text, once is enough. No other participants. Abilities are options, never compulsory jobs.",
    ...cast,
    links.length > 0 && "Direct credits between these participants: " + w.listed(links),
    "Never infer private facts or friendships. Gender is only for grammar.",
    "Focus on a filmable interaction and the contrast between these people. No background soundtrack, forced performance or career commentary. If there are three players, give the third a decision. Explicit instructions from the team take priority.",
    "Keep the following setup and payoff unless the team requests a change. Give every participant an active part. Avoid gendered pronouns and claims about how people usually behave.",
    interaction(body, data, today),
    ...(query.nonMusic ? ["Entirely non-musical. No music, singing, musical clues or performances."] : []),
    language === "ro"
      ? "Scrie în română simplă, ca între prieteni. Păstrează formulările firești din exemplu și replica exactă dacă există. Trei propoziții scurte, în total maximum 45 de cuvinte. Folosește numele fiecăruia exact cum apare mai sus. În prima pune numele și platforma. În a doua arată cum reacționează celălalt, în ultima dă poanta. Evită comentariile, limbajul de prezentator și jargonul. Dă un titlu scurt și concret."
      : "Tell a friend what happens in three short sentences, at most 65 words. Open with the action on the platform. Quote the funny line or show the exact gesture. End with the reaction itself. No vague surprise or conditional ending. Make the title the question viewers want answered.",
    "Platforms the idea may name: " + (platforms.join(", ") || "none (write the idea without a platform)"),
  ].filter(Boolean).join("\n");
}
