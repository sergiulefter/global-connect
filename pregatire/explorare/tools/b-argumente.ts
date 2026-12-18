// Agent B: prototip „candidați eligibili, fiecare cu argumente din credite”, fără scor.
// Ordinea: criterii lexicografice afișate pe card. Read-only, în memorie.
import { loadData, q, run, names, TODAY } from "./b-common";
import { indexData, type DataIndex } from "../../../src/engine/indexData";
import { closestMiddle } from "../../../src/engine/connection";
import { combinations } from "../../../src/engine/groups";
import type { ProjectType } from "../../../src/shared/enums";
import type { ActiveData } from "../../../src/shared/activeData";

let N: ReturnType<typeof names>; let X: DataIndex; let D: ActiveData;
const year = (id: string) => X.project(id).startDate.slice(0, 7);
const title = (id: string) => { const p = X.project(id); return `${p.title.slice(0, 48)} (${year(id)})`; };
const genresOfProject = (id: string): Set<string> => {
  const own = X.projectGenres(id); if (own.size) return new Set(own);
  for (const a of X.history.ancestors(id)) if (X.projectGenres(a).size) return new Set(X.projectGenres(a));
  return new Set();
};
const typeOf = (id: string): ProjectType[] => [X.project(id).type, ...[...X.history.ancestors(id)].map((a) => X.project(a).type)];
/** Creditele directe ale unui Talent (realizate, nu lineup, nu compilație, nu credit de serie ca invitat). */
const direct = (t: string) => [...X.projectsOf(t)].filter((p) => X.history.direct(p) && X.teamOn(p).has(t));
const lineups = (t: string) => [...X.projectsOf(t)].filter((p) => X.history.lineup(p));
const newest = (ids: string[]) => [...ids].sort((a, b) => X.project(b).startDate.localeCompare(X.project(a).startDate));
const role = (p: string, t: string) => X.creditRole(p, t);

type Card = { id: string; key: (number | string)[]; lines: string[] };
const print = (title: string, criteria: string, cards: Card[], k = 5) => {
  cards.sort((a, b) => { for (let i = 0; i < a.key.length; i++) { if (a.key[i] !== b.key[i]) return a.key[i] > b.key[i] ? -1 : 1; } return a.id < b.id ? -1 : 1; });
  const ties = cards.filter((c) => JSON.stringify(c.key) === JSON.stringify(cards[0].key)).length;
  console.log(`\n## ${title}\nOrdine: ${criteria}. Eligibili: ${cards.length}. La egalitate completă pe locul 1: ${ties}.`);
  for (const c of cards.slice(0, k)) { console.log(`- ${c.id.split("+").map(N.t).join(" + ")}  [cheie ${c.key.join(" / ")}]`); for (const l of c.lines) console.log(`    · ${l}`); }
};

/** Ce leagă un Candidat de un Talent: credite directe, afiș comun, colaborator comun. */
function relation(c: string, other: string) {
  const shared = newest([...X.sharedProjects(c, other)]);
  const sameBill = newest(lineups(c).filter((p) => X.talentsOn(p).has(other)));
  const via = shared.length ? null : closestMiddle(c, other, X);
  const viaText = via && `prin ${N.t(via)}: ${title(newest([...X.sharedProjects(c, via)])[0])} și ${title(newest([...X.sharedProjects(via, other)])[0])}`;
  return { shared, sameBill, via, viaText };
}

(async () => {
  const { data } = await loadData(); D = data; N = names(data); X = indexData(data, TODAY);
  const internal = (t: string) => X.talent(t).isExternal ? "External" : X.divisionName(X.talent(t).divisionId);

  // 1. Invitat la Testul Poligraf (Project Anchor, Open Role guest). Eligibili = Candidații Engine-ului (aceleași reguli).
  {
    const host = "tal_selly", show = "prj_testul_poligraf";
    const elig = run(q({ anchorType: "project", anchorId: show, limit: 1000 } as never), data).opportunities.map((o) => o.id);
    const cards = elig.map((c): Card => {
      const guestEps = newest(direct(c).filter((p) => X.project(p).type === "episode" && role(p, c) === "guest"));
      const shows = new Map<string, number>(); for (const p of guestEps) { const s = X.project(p).parentId!; shows.set(s, (shows.get(s) ?? 0) + 1); }
      const r = relation(c, host);
      const lines = [
        guestEps.length ? `Invitat în ${guestEps.length} episoade la ${shows.size} emisiuni: ${[...shows].map(([s, n]) => `${N.p(s).slice(0, 30)} ×${n}`).join(", ")}; ultima ${title(guestEps[0])}` : "Nu are apariții documentate ca invitat",
        r.shared.length ? `A lucrat direct cu Selly: ${r.shared.slice(0, 2).map(title).join("; ")}` : r.viaText ? `Nu a lucrat cu Selly; legătură ${r.viaText}` : "Nicio legătură documentată cu Selly",
        `${internal(c)}; ${X.talent(c).reach?.toLocaleString("ro") ?? "?"} urmăritori`,
      ];
      return { id: c, key: [guestEps.length ? shows.size : 0, r.shared.length ? 2 : r.via ? 1 : 0, guestEps[0] ? X.project(guestEps[0]).startDate : ""], lines };
    });
    print("Q1. Următorul invitat la Testul Poligraf", "nr. de emisiuni diferite la care a fost invitat ↓, legătura cu gazda (direct > prin cineva > nimic) ↓, data ultimei apariții ↓", cards);
  }

  // 2. Featuring pentru INNA, cu cine nu a mai lucrat. Eligibili = Candidații Engine-ului cu never_worked.
  {
    const a = "tal_inna", G = X.genresOf(a);
    const elig = run(q({ anchorType: "talent", anchorId: a, projectType: "song", collaboration: "never_worked", limit: 1000 } as never), data).opportunities.map((o) => o.id);
    const cards = elig.map((c): Card => {
      const music = newest(direct(c).filter((p) => ["song", "music_video"].includes(X.project(p).type) && ["lead", "featured"].includes(role(p, c)!)));
      const inGenre = music.filter((p) => [...genresOfProject(p)].some((g) => G.has(g)));
      const feats = music.filter((p) => X.teamOn(p).size >= 2);
      const r = relation(c, a);
      const commonProducers = [...X.collaboratorsOf(c)].filter((x) => X.collaboratorsOf(a).has(x) && X.talent(x).type === "producer");
      const lines = [
        `${X.talent(c).type === "producer" ? "Producător" : "Artist"} · ${internal(c)} · ${X.talent(c).reach?.toLocaleString("ro") ?? "?"} urmăritori`,
        inGenre.length ? `${inGenre.length} piese/videoclipuri ca artist în genurile INNA (pop, dance); ultima: ${title(inGenre[0])}` : music.length ? `${music.length} piese ca artist, niciuna etichetată în genurile INNA` : "Nicio piesă documentată ca artist",
        feats.length ? `${feats.length} colaborări muzicale cu alți artiști; ultima: ${title(feats[0])}` : "Fără colaborări muzicale documentate",
        commonProducers.length ? `Producători comuni cu INNA: ${commonProducers.map(N.t).join(", ")}` : r.viaText ? `Legătură ${r.viaText}` : "Fără legătură documentată cu INNA",
        ...(r.sameBill.length ? [`Pe același afiș cu INNA (nu e colaborare): ${r.sameBill.slice(0, 2).map(title).join("; ")}`] : []),
      ];
      return { id: c, key: [X.talent(c).type === "producer" ? 0 : 1, inGenre.length, feats.length, commonProducers.length, music[0] ? X.project(music[0]).startDate : ""], lines };
    });
    print("Q2. O piesă pentru INNA cu cineva cu care nu a mai lucrat (artiști)", "artist înaintea producătorului (sau filtru întrebat), piese în genurile INNA ↓, colaborări muzicale ↓, producători comuni ↓, ultima piesă ↓", cards);
  }

  // 3. Echipă de 3 pentru o serie de comedie (fără Anchor, filtru Comedie).
  {
    const elig = run(q({ anchorType: null, anchorId: null, resultType: "people", genreIds: ["gen_comedy"], limit: 1000 } as never), data).opportunities.map((o) => o.id);
    const comedyCredits = (t: string) => newest(direct(t).filter((p) => genresOfProject(p).has("gen_comedy")));
    const seriesExp = (t: string) => direct(t).some((p) => typeOf(p).includes("video_series"));
    const cards = combinations([...elig].sort(), 3).map((ids): Card => {
      const pairs = [[ids[0], ids[1]], [ids[0], ids[2]], [ids[1], ids[2]]];
      const worked = pairs.filter(([x, y]) => X.sharedProjects(x, y).length);
      const lines = [
        ...pairs.map(([x, y]) => { const r = relation(x, y); return `${N.t(x)} – ${N.t(y)}: ${r.shared.length ? `au lucrat împreună ×${r.shared.length}, ultima ${title(r.shared[0])}` : r.viaText ? `nu au lucrat împreună; ${r.viaText}` : "nicio legătură"}`; }),
        ids.map((t) => `${N.t(t)}: ${comedyCredits(t).length} credite de comedie${seriesExp(t) ? ", are serie" : ""}`).join("; "),
      ];
      const together = new Set(ids.flatMap((x) => ids.filter((y) => x < y).flatMap((y) => [...X.sharedProjects(x, y)])));
      return { id: ids.join("+"), key: [worked.length, ids.filter(seriesExp).length, Math.min(...ids.map((t) => comedyCredits(t).length)), together.size], lines };
    });
    print("Q3. Echipă de 3 pentru o serie nouă de comedie", "perechi care au lucrat deja împreună ↓, membri cu experiență de serie ↓, minimul creditelor de comedie ↓, proiecte comune distincte ↓", cards, 4);
  }

  // 4. Campanie (fără Anchor). Ce dovezi reale există?
  {
    const real = D.projects.filter((p) => p.type === "brand_campaign" && !/demonstration/i.test(p.source));
    console.log(`\n## Q4. „Am nevoie de cineva pentru o campanie de vară”\nCampanii reale în catalog: ${real.length} (toate cele ${D.projects.filter((p) => p.type === "brand_campaign").length} sunt fictive). Argumente posibile azi doar din fapte publice: reach, platforme, tipul de conținut, Divizie. Un răspuns onest: „Nu am campanii documentate. Spune-mi brandul, publicul sau bugetul.”`);
    const pool = D.talents.filter((t) => !t.isExternal).sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0)).slice(0, 3);
    for (const t of pool) console.log(`- ${t.name}: ${t.reach?.toLocaleString("ro")} urmăritori; platforme ${[...X.platformsOf(t.id)].join(", ")}; ${direct(t.id).length} credite directe`);
  }

  // 5. Idee Delia + The Motans: ce arăți în loc de 66.
  {
    const [a, b] = ["tal_delia", "tal_the_motans"];
    const r = relation(a, b);
    const common = [...X.collaboratorsOf(a)].filter((x) => X.collaboratorsOf(b).has(x));
    const segA = X.segmentsOf(a), segB = X.segmentsOf(b);
    console.log(`\n## Q5. Idee de videoclip pentru Delia și The Motans (pereche fixă)`);
    console.log(`- Au lucrat împreună ×${r.shared.length}: ${r.shared.map((p) => `${title(p)} [${role(p, a)}/${role(p, b)}]`).join("; ")}`);
    console.log(`- Colaboratori comuni: ${common.map(N.t).join(", ") || "-"}`);
    console.log(`- Public comun: ${[...segA].filter((s) => segB.has(s)).length} segmente; nou pentru Delia: ${[...segB].filter((s) => !segA.has(s)).length}; nou pentru The Motans: ${[...segA].filter((s) => !segB.has(s)).length} (etichete editoriale)`);
    console.log(`- Ultima piesă: Delia ${title(newest(direct(a).filter((p) => ["song", "music_video"].includes(X.project(p).type)))[0])}; The Motans ${title(newest(direct(b).filter((p) => ["song", "music_video"].includes(X.project(p).type)))[0])}`);
  }
})();
