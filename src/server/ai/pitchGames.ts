import type { Language } from "../../shared/api";
import { pairs } from "./pitchPairScenes";
import { trios } from "./pitchTrioScenes";

// Assign the actions before giving the model a scene. A Skill on one
// Talent cannot fill two parts. A null part needs no specialist Skill.
export type Scene = {
  parts: [string, string, (string | null)?];
  music?: boolean;
  signals: [RegExp, RegExp];
  // Each pair gives a filmable detail to vary with the cast and date.
  details: [string, string][];
  ro: (detail: string, a: string, b: string, c: string) => string;
  en: (detail: string, a: string, b: string, c: string) => string;
};

const scenes = [...trios, ...pairs];

export function sceneOf(text: string) {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/gest|gesture/.test(plain) && /mana in plus|extra hand/.test(plain)) return "mirror";
  if (/\bcuti|\bbox/.test(plain) && /sigilat|sealed|mister|mystery|ascuns|hidden/.test(plain)) return "box";
  if (/cuvinte|words/.test(plain) && /obligator|compulsory|cue card/.test(plain)) return "cards";
  if (/recuzit|prop\b/.test(plain) && /mime|mimic|mima|miming|mimeaz/.test(plain)) return "mime";
  if (/film|clip|video/.test(plain) && /deruleaz|rewind|backwards playback/.test(plain)) return "rewind";
  for (const [skill, signal] of challenges) if (signal.test(text) && /obiect|object/i.test(text)) return skill;
  return scenes.find(scene => scene.signals.every(signal => signal.test(plain)));
}

type Member = { id: string; name: string };

export function castScene(members: Member[], skilled: (id: string, skill: string) => boolean,
  language: Language, seed: number, nonMusic: boolean, previous?: string) {
  const prior = previous && sceneOf(previous);
  // Try both orders so a multi-skilled member cannot take the only part
  // a partner can play. Never keep draft history between requests.
  const orders = members.flatMap(a => members.filter(b => b !== a)
    .map(b => [a, b, ...members.filter(m => m !== a && m !== b)]));
  for (const scene of scenes) {
    if (scene.parts.length !== members.length || scene === prior || (nonMusic && scene.music)) continue;
    const eligible = orders.filter(order => scene.parts.every((skill, i) => !skill || skilled(order[i].id, "skl_" + skill)));
    if (!eligible.length) continue;
    const [a, b, c] = eligible[(seed >>> 12) % eligible.length].map(m => m.name.split(" (")[0]);
    const detail = scene.details[seed % scene.details.length][language === "ro" ? 0 : 1];
    return scene[language](detail, a, b, c);
  }
  return openScene(members, skilled, language, seed, previous);
}

// When a combination has no dedicated scene, build the challenge around
// one documented ability. A second participant controls the constraint.
// No invented biography or prior collaboration is needed for a sparse cast.
const actions = [
  ["acting", "joacă o scenă de despărțire", "acts out a breakup"],
  ["storytelling", "inventează o poveste polițistă", "tells a detective story"],
  ["hosting", "prezintă un premiu imaginar", "presents a fictional award"],
  ["stage_presence", "ține un discurs solemn", "gives a solemn speech"],
  ["improvisation", "improvizează o scuză", "improvises an excuse"],
  ["interviewing", "conduce un interviu", "conducts an interview"],
  ["directing", "regizează o scenă de urmărire", "directs a chase scene"],
  ["songwriting", "scrie o declarație de dragoste", "writes a love letter"],
] as const;
const objects = [
  ["un cartof", "a potato"], ["o cheie", "a key"], ["o șosetă", "a sock"],
  ["o medalie", "a medal"], ["un fier de călcat", "an iron"], ["un inel", "a ring"],
  ["o umbrelă", "an umbrella"], ["un papuc", "a slipper"], ["o periuță de dinți", "a toothbrush"],
] as const;

function openScene(members: Member[], skilled: (id: string, skill: string) => boolean,
  language: Language, seed: number, previous?: string) {
  const ro = language === "ro";
  const choices = members.flatMap(member => actions.filter(([skill]) => skilled(member.id, "skl_" + skill))
    .map(action => ({ member, action })));
  const selected = choices.length ? choices[seed % choices.length] : undefined;
  const lead = selected?.member ?? members[seed % members.length];
  const [a, b, c] = [lead, ...members.filter(m => m !== lead)].map(m => m.name.split(" (")[0]);
  const action = selected?.action[ro ? 1 : 2] ?? (ro ? "prezintă un obiect misterios" : "presents a mystery object");
  const props = objects.filter(([romanian, english]) => !previous?.includes(romanian) && !previous?.includes(english));
  const prop = (props.length ? props[(seed >>> 10) % props.length] : objects[0])[ro ? 0 : 1];
  const reveal = c ?? b;
  const partner = members.find(m => m !== lead)!;
  // Vary the obstacle as well as the object. The third member can
  // introduce the obstacle without taking over the other two parts.
  const prior = previous && sceneOf(previous);
  const turns = challenges.filter(([skill, signal]) => skilled(partner.id, "skl_" + skill)
    && !(skill === "acting" && prior === "mirror") && !(previous && signal.test(previous)));
  if (turns.length) {
    const turn = turns[(seed >>> 6) % turns.length];
    if (c && turn[0] === "acting") {
      return ro
        ? `${a} ${action}. ${b} mimează fiecare gest în spate. ${c} ridică pe ascuns ${prop} deasupra capului. ${b} imită și acest gest. ${a} vede în monitor o mână în plus și se întoarce.`
        : `${a} ${action}. Behind them, ${b} copies every gesture. ${c} secretly raises ${prop}. ${b} copies that too. ${a} spots an extra hand on the monitor and turns around.`;
    }
    const setup = c
      ? (ro ? `${c} alege pe loc o temă obligatorie pentru scenă, ${prop}.` : `${c} picks a compulsory subject for the scene, ${prop}.`)
      : (ro ? `${b} aduce ${prop}.` : `${b} brings ${prop}.`);
    const start = `${a} ${action}. ${setup} `;
    return start + turn[ro ? 2 : 3](a, b);
  }
  const options = ["box", "cards", "mime", "rewind"].filter(key => key !== prior);
  const mode = options[(seed >>> 8) % options.length];
  if (mode === "mime") {
    return ro
      ? `${a} ${action}. ${b} mimează o convorbire. În loc de telefon, ${reveal} îi întinde lui ${a} ${prop} pe post de recuzită. ${a} răspunde fără să iasă din rol, iar telefonul adevărat începe să sune.`
      : `${a} ${action}. ${b} mimes a call. ${reveal} hands over ${prop} as a prop phone. ${a} answers in character just as the real phone rings.`;
  }
  if (mode === "rewind") {
    return ro
      ? `${a} ${action}. ${b} filmează cum ${a} lasă să cadă ${prop} și pocnește din degete. ${reveal} derulează filmarea invers. La pocnet, obiectul sare de pe podea direct în mâna lui ${a}.`
      : `${a} ${action}. ${b} films ${a} dropping ${prop} and snapping their fingers. ${reveal} rewinds the clip. At the snap the object flies back into the hand of ${a}.`;
  }
  if (mode === "cards") {
    return ro
      ? `${a} ${action}. ${b} arată pe rând cuvintele obligatorii. ${reveal} strecoară pe ultima foaie „${prop}”. Încheie cu replica prin care ${a} dă un sens nou cuvintelor.`
      : `${a} ${action}. ${b} holds up cue cards with compulsory words. ${reveal} slips “${prop}” onto the last card. Give the line ${a} uses to make it fit.`;
  }
  return ro
    ? `${a} ${action}. ${b} aduce o cutie sigilată și cere ca obiectul ascuns să joace rolul principal. ${reveal} scoate ${prop}. Arată cum ${a} folosește obiectul în ultimul cadru.`
    : `${a} ${action}. ${b} brings a sealed box and insists its contents play the lead. ${reveal} pulls out ${prop}. Show how ${a} uses it in the final shot.`;
}

// These interruptions work with an unfamiliar prop, irrespective of the
// lead's specialty. The partner has to change what the lead does next.
type Reaction = (a: string, b: string) => string;
const challenges: [string, RegExp, Reaction, Reaction][] = [
  ["interviewing", /intrebare|întrebare|question/i,
    (a, b) => `${b} întrerupe scena pentru un interviu cu obiectul. ${a} dă voce obiectului și răspunde la prima întrebare cu un reproș la adresa lui ${b}. Citează reproșul.`,
    (a, b) => `${b} interrupts to interview the object. ${a} voices it and answers the first question with a complaint about ${b}. Quote the complaint.`],
  ["acting", /statu|statue/i,
    (a, b) => `${b} joacă rolul unei statui cu obiectul în mână. ${a} încearcă să ia obiectul fără să întrerupă scena. Statuia schimbă mâna de fiecare dată când ${a} privește în altă parte.`,
    (a, b) => `${b} plays a statue holding the object. ${a} needs it to finish the scene. The statue switches hands every time ${a} looks away.`],
  ["hosting", /licit|auction/i,
    (a, b) => `${b} transformă scena într-o licitație fictivă. ${a} ridică mâna ca să protesteze. ${b} strigă „Adjudecat!” și îi dă obiectul.`,
    (a, b) => `${b} starts a mock auction. ${a} raises a hand to protest. ${b} shouts “Sold!” and hands over the object.`],
  ["storytelling", /martor|witness/i,
    (a, b) => `${b} prezintă obiectul drept singurul martor. ${a} încearcă să-l ascundă, dar ${b} arată că s-a filmat totul în oglindă.`,
    (a, b) => `${b} introduces the object as the only witness. ${a} tries to hide it. ${b} reveals that a mirror caught everything.`],
  ["songwriting", /slogan/i,
    (a, b) => `${b} scrie un slogan pentru obiect pe spatele unei foi. ${a} citește din greșeală și nota de pe margine, „Aici ne prefacem că ne place”.`,
    (a, b) => `${b} writes a slogan for the object. ${a} reads the margin note out loud too, “This is where we pretend to like it.”`],
];
