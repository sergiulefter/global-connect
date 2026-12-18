# D: inventar Demonstration Values din Neon (dump JSON). Rulare: python -I d-demo-values.py neon.json
import json, sys, re
sys.stdout.reconfigure(encoding="utf8")
d = json.load(open(sys.argv[1], encoding="utf8"))["data"]
T = {t["id"]: t for t in d["talents"]}; P = {p["id"]: p for p in d["projects"]}
B = {b["id"]: b for b in d["brands"]}
print("== FEES")
fees = [t for t in d["talents"] if t.get("fee") is not None]
print(len(fees), "talente cu fee; suma", sum(t["fee"] for t in fees))
from collections import Counter
print("pe divizie", Counter(t["divisionId"] for t in fees), "ext", Counter(t["isExternal"] for t in fees))
print("valori", sorted(Counter(t["fee"] for t in fees).items()))
mk = Counter()
for t in fees:
    s = t["source"]
    m = re.findall(r"[^;]*(?:fee|Fee|Demonstration|demo)[^;]*", s)
    mk[tuple(m)] += 1
for k, v in mk.items(): print(v, k)
print("sample source:", fees[0]["source"])
print("== BUDGETS")
bud = [p for p in d["projects"] if p.get("budget") is not None]
print(len(bud), "proiecte cu buget")
for p in bud: print(" ", p["id"], p["type"], p["status"], p["startDate"], p["budget"], "|", [x for x in re.split(r";\s*", p["source"]) if re.search(r"emonstration|demo|budget|Budget", x)][:2])
print("== PROPOSED")
for p in d["projects"]:
    if p["status"] == "proposed": print(" ", p["id"], p["title"], p["startDate"], p["budget"], p["source"][:100])
print("== UNAVAILABILITY")
for u in d["unavailability"]: print(" ", u)
print("== EXCLUSIVITIES")
for u in d["exclusivities"]: print(" ", u)
print("== RESTRICTIONS", d["restrictions"])
print("== BRANDS")
for b in d["brands"]: print(" ", b)
print("== CAMPAIGNS")
for p in d["projects"]:
    if p["type"] == "brand_campaign":
        pt = [(x["talentId"], x["role"]) for x in d["projectTalents"] if x["projectId"] == p["id"]]
        print(" ", p["id"], p["title"], p["brandId"], p["status"], p["startDate"], p["endDate"], p["budget"], pt, "|", p["source"][:60])
print("== OPEN ROLES")
for r in d["projectRoles"]: print(" ", r, P[r["projectId"]]["title"], P[r["projectId"]]["status"], P[r["projectId"]]["type"])
print("== projectSkills by project", Counter(P[x["projectId"]]["title"] for x in d["projectSkills"]))
print("== returningGuests", [(p["id"], p["returningGuests"]) for p in d["projects"] if p["returningGuests"]])
print("== source markers across all tables")
for name in ("talents", "projects", "brands", "unavailability", "exclusivities"):
    c = Counter()
    for r in d[name]:
        if re.search(r"emonstration", r["source"]): c["contine 'Demonstration'"] += 1
        else: c["fara marker"] += 1
    print(name, dict(c))
