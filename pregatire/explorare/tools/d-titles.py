# D: calitatea titlurilor. Rulare: python -I d-titles.py neon.json
import json, sys, re
from collections import Counter, defaultdict
sys.stdout.reconfigure(encoding="utf8")
d = json.load(open(sys.argv[1], encoding="utf8"))["data"]
P = d["projects"]; T = {t["id"]: t for t in d["talents"]}
pats = {
 "Official Video/Music Video/Audio/Lyric": r"official (music )?video|official audio|lyric video|official visuali[sz]er|\bvideoclip oficial|\blyrics?\b|\(video\)|\(audio\)|\| ?official",
 "(Detectorul de Minciuni)": r"detectorul de minciuni",
 "TESTUL POLIGRAF in titlu": r"testul poligraf",
 "vs.": r"\bvs\.?\b",
 "TOT CU MAJUSCULE (>=60% litere mari, >=8 litere)": None,
 "emoji/simboluri": r"[\U0001F300-\U0001FAFF\u2600-\u27BF]",
 "hashtag/#": r"#\w+",
 "pipe |": r"\|",
 "feat/x in titlu": r"\bfeat\.?|\bft\.?|\bx\b",
}
def caps(t):
    L = [c for c in t if c.isalpha()]
    return len(L) >= 8 and sum(c.isupper() for c in L) / len(L) >= 0.6
byt = defaultdict(Counter); ex = defaultdict(list)
for p in P:
    for k, rx in pats.items():
        hit = caps(p["title"]) if rx is None else re.search(rx, p["title"], re.I)
        if hit: byt[k][p["type"]] += 1; ex[k].append(p["title"])
print("Total proiecte", len(P))
for k in pats:
    tot = sum(byt[k].values()); print(f"\n[{k}] {tot}", dict(byt[k]))
    for e in ex[k][:6]: print("   ", e[:110])
ep = [p for p in P if p["type"] == "episode"]
print("\nEpisoade", len(ep), "cu titlul = „...: TESTUL POLIGRAF (Detectorul de Minciuni)”", sum(1 for p in ep if "Detectorul de Minciuni" in p["title"]))
print("Titluri >90 caractere", sum(1 for p in P if len(p["title"]) > 90), [p["title"][:100] for p in P if len(p["title"]) > 90][:5])
print("\nTitluri duplicate exacte:", [(t, c) for t, c in Counter(p["title"] for p in P).items() if c > 1][:20])
low = defaultdict(list)
for p in P: low[re.sub(r"[^a-z0-9]", "", p["title"].lower())].append(p["id"])
print("Titluri duplicate după normalizare:", [(k, v) for k, v in low.items() if len(v) > 1][:20])
# surse
print("\n== SURSE proiecte")
nosrc = [p for p in P if not p["source"].strip()]
print("fără sursă", len(nosrc))
def kind(s):
    if "emonstration" in s: return "Demonstration"
    if "youtube.com" in s or "youtu.be" in s: return "youtube"
    if re.search(r"https?://", s): return "alt URL"
    return "fără URL"
c = Counter(kind(p["source"]) for p in P); print(c)
print("fără URL:", [(p["id"], p["source"][:80]) for p in P if kind(p["source"]) == "fără URL"][:10])
dom = Counter()
for p in P:
    for u in re.findall(r"https?://([^/\s;,)]+)", p["source"]): dom[u.replace("www.", "")] += 1
print("domenii sursă (proiecte)", dom.most_common(25))
# surse nu-youtube pe music_video/song/episode
print("music_video/song fără link YouTube:", [(p["id"], p["source"][:70]) for p in P if p["type"] in ("music_video","song") and "youtu" not in p["source"] and "emonstration" not in p["source"]][:15])
print("sursă = doar wikipedia/imdb/cinemagia:", Counter(re.findall(r"https?://(?:www\.)?([^/]+)/", p["source"])[0] for p in P if re.findall(r"https?://", p["source"]) and "youtu" not in p["source"] and "emonstration" not in p["source"]).most_common(15))
print("\n== SURSE talente")
tn = [t for t in d["talents"] if not re.search(r"https?://", t["source"])]
print("talente fără URL", [(t["id"], t["source"][:60]) for t in tn])
dom = Counter()
for t in d["talents"]:
    for u in re.findall(r"https?://([^/\s;,)]+)", t["source"]): dom[u.replace("www.", "")] += 1
print(dom.most_common(15))
