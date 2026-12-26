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

function hashKey(key: string) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash;
}

function startingPoint(key: string, ro: boolean, previous?: Pitch) {
  const hash = hashKey(key);
  // Skip suggestions already present in the visible version, including
  // inflected forms such as "mesajul". Never share draft history across cards.
  const prior = previous && (previous.title + " " + previous.text).toLowerCase();
  function pick(options: readonly (readonly [string, string])[], seed: number) {
    const choices = options.map((entry) => entry[ro ? 0 : 1]);
    const unused = prior && choices.filter((choice) =>
      !choice.split(" ").some((word) => word.length >= 4 && prior.includes(word)));
    const pool = unused?.length ? unused : choices;
    return pool[seed % pool.length];
  }
  const place = pick(places, hash);
  const device = pick(devices, Math.floor(hash / places.length));
  return ro ? place + " și " + device : place + " and " + device;
}

// Only supply fiction for a new song. A revision must keep the team's story.
export function songDirection({ query, opportunity, language, revise }: PitchBody) {
  if (!query.pairHistory || revise || query.ideaConstraints?.length) return [];
  if (!query.projectType && !query.anchorId && query.resultType === "groups") {
    const scene = startingPoint(opportunity.id, language === "ro");
    return [language === "ro"
      ? `Propune o acțiune în afara studioului. Pornește de la ${scene}. Ce face fiecare și cum se termină? Evită discuțiile despre compoziție.`
      : `Set the action outside the studio using ${scene}. What does each participant do and how does it end? Skip the songwriting process.`];
  }
  if (query.projectType !== "song") return [];
  const key = [query.anchorId, ...opportunity.members.map((t) => t.id)].filter(Boolean).sort().join("/");
  const cue = startingPoint(key, language === "ro");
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
  const cue = startingPoint(opportunity.id + "/" + previous.title, language === "ro", previous);
  if (language === "ro") return "\nSchimbă titlul, locul, acțiunea și finalul. Păstrează participanții, formatul și cerințele explicite. Folosește propoziții scurte și nume în loc de pronume. Lasă deoparte obiectele și acțiunile din prima versiune. Dacă cerințele echipei permit, folosește aceste elemente de ficțiune: " + cue + ".";
  return "\nChoose a new title, setting, central action and ending. Preserve the requested cast, format and explicit constraints. Do not retell the previous idea. Leave out the objects and actions from the draft above. Use this new fictional situation unless it conflicts with a team requirement: " + cue + ".";
}

// Fictional starting points only. Keep both artists active in the scene.
const duets = [
  ["Două mesaje vocale se suprapun la refren. Abia atunci se aude că amândoi sună de la aceeași petrecere.", "Two voice messages overlap in the chorus. The background sound reveals both calls came from the same party."],
  ["Prima voce își ia rămas-bun la gară. A doua are un bilet pentru același tren.", "One says goodbye at the station. The other has a ticket for the same train."],
  ["Prima voce cântă despre un inel pierdut. A doua îl scoate din buzunar chiar înainte de refren.", "One sings about a lost ring. The other takes it out of a pocket just before the chorus."],
  ["Unul promite că nu mai sună. Celălalt transformă sunetul apelurilor ratate în refren.", "One promises to stop calling. The other builds the chorus from missed calls."],
  ["Prima voce povestește cum a câștigat o cursă. A doua dezvăluie cine a mutat linia de sosire.", "One boasts of winning a race. The other reveals who moved the finish line."],
  ["Unul cere cheia înapoi. Celălalt cântă despre yala deja schimbată.", "One asks for the key back. The other sings about changing the lock."],
  ["Două scuze diferite pentru aceeași întârziere se bat cap în cap la refren.", "Two conflicting excuses for being late collide in the chorus."],
  ["Prima voce cântă despre o scrisoare fără răspuns. A doua citește adresa greșită de pe plic.", "One sings about an unanswered letter. The other reads the wrong address on the envelope."],
  ["Unul repetă o cerere în căsătorie. Celălalt aude totul prin perete și răspunde în refren.", "One rehearses a proposal. The other hears through the wall and answers in the chorus."],
  ["Unul vinde o chitară. Celălalt recunoaște melodia din anunț și o termină în refren.", "One advertises a guitar for sale. The other recognizes the tune in the ad and finishes it in the chorus."],
  ["Unul cântă despre un taxi pierdut, celălalt dezvăluie că el era la volan.", "One sings about a missed taxi. The other turns out to be the driver."],
  ["Prima voce descrie o întâlnire perfectă. A doua cântă lista de lucruri care au mers prost.", "One describes a perfect date. The other sings a list of everything that went wrong."],
] as const;

const stories = [
  ["Unul montează un afiș uriaș cu propriul chip. Celălalt deschide fereastra din dreptul gurii și vorbește în locul lui.", "One hangs a giant self-portrait. The other opens a window at mouth level and speaks for the portrait."],
  ["Într-o cabină foto, unul schimbă pe furiș o poză. Celălalt arată că aparatul a fotografiat chiar schimbul.", "One swaps a picture in a photo booth. The other reveals a photo of the swap itself."],
  ["Unul ghicește obiecte cu ochii închiși. Celălalt îi dă propriul telefon și îl sună când greșește.", "One guesses objects blindfolded. The other hands over the guesser's own phone and calls it after a wrong guess."],
  ["Unul mimează o oglindă. Celălalt încearcă să-l prindă greșind și uită primul mișcarea.", "One acts as a mirror. The other tries to catch a mistake and misses the first move."],
  ["Unul schimbă etichetele de pe două valize. Celălalt le deschide și arată că au împachetat exact aceleași lucruri.", "One switches suitcase tags. The other opens both to reveal identical contents."],
  ["Unul aranjează piesele de domino pentru o surpriză. Celălalt mută ultima piesă ca să schimbe mesajul.", "One sets up a domino surprise. The other moves the last tile to change the message."],
  ["Unul desenează un portret fără să privească foaia. Celălalt întoarce foaia și recunoaște propriul câine.", "One draws a portrait without looking down. The other turns it over and recognizes a dog."],
  ["Unul ascunde un cadou într-un tort. Celălalt aduce un tort identic și nimeni nu mai știe pe care să-l taie.", "One hides a gift in a cake. The other brings an identical cake and neither knows which to cut."],
  ["Unul pregătește o farsă într-un lift. Celălalt deschide ușile de pe partea opusă.", "One sets up a prank in a lift. The other opens the doors on the opposite side."],
  ["Unul desenează o hartă. Celălalt o întoarce și descoperă un portret.", "One draws a treasure map. The other turns it over to reveal a portrait in the route."],
  ["Unul încearcă să treacă neobservat printr-o piață. Celălalt îl recunoaște după mers și îl imită.", "One tries to slip through a market unnoticed. The other recognizes and mimics the walk."],
  ["Unul se preface că a marcat un coș spectaculos. Celălalt întoarce camera și arată scara pe care stă primul.", "One celebrates a trick shot. The other turns the camera to reveal the ladder the player is standing on."],
  ["Unul ascunde indicii într-o bibliotecă. Celălalt rezolvă jocul direct din istoricul împrumuturilor.", "One hides clues in a library. The other solves the puzzle from the borrowing records."],
] as const;

export function historyDirection({ query, opportunity, language, revise }: PitchBody, performanceBrief: boolean, date = "") {
  if (query.projectType || !query.anchorId || revise || query.ideaConstraints?.length) return [];
  const ro = language === "ro";
  const pair = [query.anchorId, opportunity.members[0].id].sort().join("/");
  // Keep the action and payoff together. Unrelated setting and prop
  // prompts often left one performer doing little more than playing a beat.
  const scenes = performanceBrief ? duets : stories;
  // Fold high bits into the low ones before choosing from a small list.
  // Rotate daily without storing any draft or sharing history across users.
  const hash = hashKey(pair);
  const scene = scenes[(((hash ^ (hash >>> 16)) >>> 0) + hashKey(date)) % scenes.length];
  if (ro) return [
    performanceBrief ? "Propune un duet în care a doua voce dezvăluie un secret." : "Propune o poveste pentru un clip scurt fără muzică.",
    "Pornește de la această situație fictivă: " + scene[0],
    "Începe cu formatul și platforma permisă. Folosește numele fiecăruia lângă un verb simplu, la prezent. Încheie chiar în clipa dezvăluirii. Fără concluzii despre colaborare, stil sau ritm. Cel mult 40 de cuvinte.",
  ];
  return [
    performanceBrief ? "Pitch a duet where the second voice changes the meaning of the first verse." : "Pitch a short non-musical scene.",
    "Use this fictional situation as a starting point: " + scene[1],
    "Open with the format and one permitted platform. Give each artist a specific action and show the outcome. Omit quoted lyrics, jargon and commentary.",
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
