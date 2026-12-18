import type { ActiveData } from "../../shared/activeData";
import type { Pitch, PitchBody } from "../../shared/api";

// Combine a setting and a storytelling device rather than giving every pair
// the same example. A pair's brief is stable across users and cache misses.
const places = [
  ["o gară", "a train station"], ["un far", "a lighthouse"], ["un lift", "an elevator"],
  ["o bibliotecă", "a library"], ["un cinematograf", "a cinema"], ["un tramvai", "a tram"],
  ["un pod", "a bridge"], ["un târg de vechituri", "a flea market"], ["o piață de flori", "a flower market"],
  ["o grădină", "a garden"], ["un teren de baschet", "a basketball court"], ["un hotel", "a hotel"],
  ["o cabină foto", "a photo booth"], ["o cafenea", "a café"], ["o piscină", "a pool"],
  ["un parc de distracții", "a fairground"], ["o brutărie", "a bakery"],
] as const;
const devices = [
  ["un mesaj trimis din greșeală", "a misdirected message"], ["un ceas oprit", "a stopped clock"],
  ["un bilet scris pe ambele fețe", "a note written on both sides"], ["un ritm ascuns", "a hidden rhythm"],
  ["o fotografie ruptă", "a torn photograph"], ["un cod secret", "a secret code"],
  ["un cuvânt cu două sensuri", "a word with two meanings"], ["un obiect pierdut", "a lost object"],
  ["un desen neterminat", "an unfinished drawing"], ["o voce misterioasă", "a mysterious voice"],
  ["un semn înțeles greșit", "a misunderstood signal"], ["un ecou", "an echo"],
  ["o cheie fără etichetă", "an unmarked key"], ["o umbră care se mișcă singură", "a shadow moving by itself"],
  ["un pariu uitat", "a forgotten bet"], ["o pană de curent", "a power cut"],
  ["două valize identice", "two identical suitcases"], ["o hartă desenată de mână", "a hand-drawn map"],
  ["un schimb de identități", "a case of mistaken identity"],
] as const;

function startingPoint(key: string, offset: number, ro: boolean, previous?: Pitch) {
  // FNV-1a spreads similar catalogue IDs across both lists.
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  // Skip suggestions already present in the visible version, including
  // inflected forms such as "mesajul". Never share draft history across cards.
  const prior = previous && (previous.title + " " + previous.text).toLowerCase();
  function pick(options: readonly (readonly [string, string])[], seed: number) {
    const choices = options.map((entry) => entry[ro ? 0 : 1]);
    const unused = prior && choices.filter((choice) =>
      !choice.split(" ").some((word) => word.length >= 4 && prior.includes(word)));
    const pool = unused?.length ? unused : choices;
    return pool[(seed + offset) % pool.length];
  }
  const place = pick(places, hash);
  const device = pick(devices, Math.floor(hash / places.length));
  return ro ? place + " și " + device : place + " and " + device;
}

// Only supply fiction for a new song. A revision must keep the team's story.
export function songDirection({ query, opportunity, language, revise }: PitchBody) {
  if (!query.pairHistory || revise || query.ideaConstraints?.length) return [];
  if (!query.projectType && !query.anchorId && query.resultType === "groups") {
    const scene = startingPoint(opportunity.id, 0, language === "ro");
    return [language === "ro"
      ? `Propune o acțiune în afara studioului. Pornește de la ${scene}. Ce face fiecare și cum se termină? Evită discuțiile despre compoziție.`
      : `Set the action outside the studio using ${scene}. What does each participant do and how does it end? Skip the songwriting process.`];
  }
  if (query.projectType !== "song") return [];
  const key = [query.anchorId, ...opportunity.members.map((t) => t.id)].filter(Boolean).sort().join("/");
  const cue = startingPoint(key, 0, language === "ro");
  const choices = [
    ["Fiecare voce descrie alt moment al aceleiași zile. Ce le unește la refren?", "Give each voice a different hour of the same day. What brings them together in the chorus?"],
    ["Prima voce pune o întrebare. A doua răspunde schimbând un singur cuvânt.", "One voice asks a question. The other answers by changing one word."],
    ["Fiecare propune alt final. În refren cântă ce ar fi făcut împreună.", "Give each voice a different ending. In the chorus they sing what they would have done together."],
    ["Prima strofă spune o minciună. Un amănunt din refren o dă de gol.", "The opening verse tells a lie. A detail in the chorus gives it away."],
  ];
  const action = choices[Array.from(key).reduce((n, c) => n + c.charCodeAt(0), 0) % choices.length];
  return [language === "ro"
    ? `Povestea din versuri are două elemente fictive, ${cue}. ${action[0]} Dă piesei un titlu din poveste. Menționează platforma doar ca loc de lansare. Fără filmări sau etichete de stil.`
    : `Build the lyrics around two fictional elements, ${cue}. ${action[1]} Take the title from this story. Name a platform only as the release destination. Skip filming and genre labels.`];
}

// A new title supplies a different starting point on each revision, even
// when the cast, format and previous constraints must all stay the same.
export function anotherDirection({ opportunity, language }: PitchBody, previous: Pitch) {
  const cue = startingPoint(opportunity.id + "/" + previous.title, 0, language === "ro", previous);
  if (language === "ro") return "\nSchimbă titlul, locul, acțiunea și finalul. Păstrează participanții, formatul și cerințele explicite. Folosește propoziții scurte și nume în loc de pronume. Lasă deoparte obiectele și acțiunile din prima versiune. Dacă cerințele echipei permit, folosește aceste elemente de ficțiune: " + cue + ".";
  return "\nChoose a new title, setting, central action and ending. Preserve the requested cast, format and explicit constraints. Do not retell the previous idea. Leave out the objects and actions from the draft above. Use this new fictional situation unless it conflicts with a team requirement: " + cue + ".";
}

export function historyDirection({ query, opportunity, language, revise }: PitchBody, performanceBrief: boolean) {
  if (query.projectType || !query.anchorId || revise || query.ideaConstraints?.length) return [];
  const ro = language === "ro";
  const pair = [query.anchorId, opportunity.members[0].id].sort().join("/");
  const cue = startingPoint(pair, performanceBrief ? 0 : 1, ro);
  if (ro) return [
    performanceBrief
      ? "Propune un moment muzical original. Spune ce interpretează fiecare și cum schimbă a doua voce sensul primei replici."
      : "Construiește o poveste în afara studioului. Alege un format potrivit pentru abilitățile celor doi. Arată ce face fiecare în loc să descrii cum se compune o piesă.",
    "Pornește de la două elemente de ficțiune: " + cue + ".",
    "Scrie circa 35 de cuvinte în română. Folosește trei propoziții simple. În prima numește formatul și o platformă permisă, dacă există. Scrie numele fiecăruia lângă acțiunea sa. Spune concret cum se termină povestea. Inspiră titlul din loc și din obiect. Fără explicații despre stil, proces sau public. Verifică acordurile.",
  ];
  return [
    performanceBrief
      ? "Pitch an original musical moment. Show what each performs and how the second voice changes the meaning of the first line."
      : "Set a story outside the studio in a format that fits their skills. Show what each person does in the story. Skip the songwriting process.",
    "Build the fiction around these two elements: " + cue + ".",
    "Write three short sentences, about 35 words. Open with the format and one permitted platform if available. Name both participants and use their skills. Show exactly what is revealed at the end. Use the setting and object in the title. Skip jargon and audience commentary.",
  ];
}

// Give the model a way to show the chosen medium through concrete actions.
// Keep the platform on the last line of the facts so revisions can replace it.
export function ideaDirection(opportunity: PitchBody["opportunity"], language: PitchBody["language"], data: ActiveData) {
  const ro = language === "ro";
  let direction: string;
  switch (opportunity.ideaType) {
    case "live_show":
      direction = ro
        ? "Descrie un singur spectacol pe scenă. Pentru cântăreți, începe cu «Un concert». Descrie un moment precis, nu o listă de stiluri muzicale. Ce gest sau sunet neobișnuit deschide concertul? Cum îi răspunde celălalt artist? Ce revine la bis? Fără episoade, ateliere de compoziție sau concursuri."
        : "Pitch one stage performance. For singers start with a concert. Focus on one moment that requires both performers. What unexpected gesture or sound opens the concert? How does the other performer answer? What comes back for the encore? Avoid generic medleys, claims about hits or alternating sets. No episodes, songwriting workshops or contests.";
      break;
    case "music_video": {
      const actor = opportunity.members.find((m) =>
        data.talentSkills.some((s) => s.talentId === m.id && s.skillId === "skl_acting"));
      direction = actor
        ? `Build the video around ${actor.name}'s acting. Give this character a concrete goal. Show a physical action by each artist that changes the outcome. The last shot should change how we understand the opening. Tell it through actions we can see, without commentary.`
        : "Pitch a performance video. Let each performer introduce a distinctive movement or visual motif in time with the music. Show what they each do and how those actions create one unexpected final image.";
      direction += " Make the title name something we actually see. Choose a real location that fits the artists. Let the ending follow from their actions, without relying on stock props or optical illusions. Introduce the platform with the video in the opening sentence.";
      break;
    }
    case "song":
      direction = ro
        ? "Spune o poveste prin sunet. În strofă, artistul cântă despre o întâmplare precisă. Alege un detaliu din acea scenă care schimbă ritmul sau sensul refrenului. Ce înțelegem abia la refren? Fără indicații de filmare."
        : "Tell a story through sound. What exactly happened to the narrator in the verse? Use a detail from that scene to change the rhythm or meaning of the chorus. What do we only find out at the chorus? No video directions.";
      break;
    default: return [];
  }
  return [
    "Make the idea specific to these people through their documented abilities. Show their actions. Skip skill descriptions. Audience segments are editorial categories, never evidence of a following. Omit audience claims entirely. Leave production to producers. Do not assign an instrument without evidence. Follow the team's explicit revision requests over these creative suggestions.",
    direction,
    ro
      ? "Scrie în română simplă, în trei fraze scurte. Verifică fiecare cuvânt și acord. Alege un titlu concret. Include o platformă permisă pentru difuzare dacă există. Fără concluzii despre stil, energie, abilități sau public."
      : "Write three short sentences with a concrete title. Include one allowed distribution platform if available. Skip conclusions about style, energy, skills or audiences.",
  ];
}
