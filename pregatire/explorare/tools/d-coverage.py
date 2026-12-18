# D: acoperire pe Talente/Divizii. Rulare: python -I d-coverage.py neon.json
import json, sys
from collections import Counter, defaultdict
sys.stdout.reconfigure(encoding="utf8")
d = json.load(open(sys.argv[1], encoding="utf8"))["data"]
T = {t["id"]: t for t in d["talents"]}; P = {p["id"]: p for p in d["projects"]}
div = {x["id"]: x["name"] for x in d["divisions"]}
print("DIVISII", div)
byd = defaultdict(list)
for t in d["talents"]: byd[t["divisionId"]].append(t)
for k, v in byd.items(): print(div[k], len(v), "ext" if v[0]["isExternal"] else "", "| isExternal:", Counter(x["isExternal"] for x in v))
print("tip talent", Counter(t["type"] for t in d["talents"]))
cred = defaultdict(Counter); ids = defaultdict(set)
for pt in d["projectTalents"]:
    p = P[pt["projectId"]]; cred[pt["talentId"]][p["type"]] += 1; ids[pt["talentId"]].add(pt["projectId"])
rows = []
for t in d["talents"]:
    c = cred[t["id"]]
    rows.append((sum(c.values()), t, c))
rows.sort(key=lambda r: -r[0])
hdr = "tot song mv  ep  film ser fest live camp"
print("\nTOP 30 credite")
print(f"{'Talent':26} {'div':5} {'reach':>9} {'tip':9} {hdr}")
sd = {"div_global_records": "GR", "div_global_talent_united": "GTU", "div_externi": "EXT"}
def line(n, t, c):
    return f"{t['name'][:26]:26} {sd[t['divisionId']]:5} {str(t['reach']):>9} {t['type']:9} {n:3} {c['song']:4} {c['music_video']:3} {c['episode']:3} {c['film']:4} {c['video_series']:3} {c['festival']:4} {c['live_show']:4} {c['brand_campaign']:4}"
for n, t, c in rows[:30]: print(line(n, t, c))
print("\nDistribuție credite/Talent: ", Counter(min(n, 10) for n, _, _ in rows))
print("Talente cu 0 credite:", [t["name"] for n, t, c in rows if n == 0])
print("Talente cu <=2 credite:", len([1 for n, t, c in rows if n <= 2]))
print("\nPe divizie: credite medii")
for k in div:
    xs = [n for n, t, c in rows if t["divisionId"] == k]
    print(div[k], "talente", len(xs), "credite", sum(xs), "medie", round(sum(xs) / len(xs), 1), "mediana", sorted(xs)[len(xs) // 2])
print("\nTOATE Talentele Global Records și GTU")
for k in ("div_global_records", "div_global_talent_united"):
    print("##", div[k])
    for n, t, c in rows:
        if t["divisionId"] == k: print(line(n, t, c))
names = ["INNA", "Delia", "Alex Velea", "Smiley", "Connect-R", "Antonia", "Andra", "MIRA", "The Motans", "Nicole Cherry", "Carla's Dreams", "Puya", "Killa Fonic", "Irina Rimes", "Alina Eremia", "Dorian Popa", "Lidia Buble", "Vescan", "Tzancă Uraganu", "Sickotoy"]
print("\nNUME MARI MUZICĂ (potrivire prin nume)")
for q in names:
    m = [(n, t, c) for n, t, c in rows if q.lower() in t["name"].lower()]
    if not m: print(f"{q:26} --- NU E ÎN DATE")
    for n, t, c in m: print(line(n, t, c))
