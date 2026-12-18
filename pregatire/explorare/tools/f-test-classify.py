# Agent F: clasifică testele din src/server/ai după out-f-testtrace.jsonl (vezi f-vitest-setup.ts).
import json, collections
rows=[json.loads(l) for l in open("out-f-testtrace.jsonl",encoding="utf-8")]
def group(f):
    if f.startswith("interpret"): return "interpret*"
    if f.startswith("pitch"): return "pitch*"
    if f.startswith("extract"): return "extract*"
    if f.startswith("evaluation"): return "evaluation*"
    return "alte (modelClient, modelOutput, periods)"
tab=collections.defaultdict(collections.Counter)
for r in rows:
    g=group(r["file"])
    if r["fakes"]==0: k="fără fakeModel (funcții pure/validatoare/Engine)"
    elif r["modelCalls"]==0: k="cu fakeModel, dar modelul NU e apelat (regulă regex/refuz înainte de model)"
    elif r["scripted"]>0: k="model scriptat (răspunsul modelului e fixat în test), verifică transformarea"
    else: k="fakeModel gol, modelul apelat (răspuns {})"
    tab[g][k]+=1
for g,c in tab.items():
    print(g, sum(c.values()))
    for k,v in c.most_common(): print("   ",v,k)
print("TOTAL", len(rows))
# pe fișier, doar interpret*
pf=collections.defaultdict(collections.Counter)
for r in rows:
    if r["file"].startswith("interpret"):
        k="pure" if r["fakes"]==0 else ("regex" if r["modelCalls"]==0 else "scriptat")
        pf[r["file"]][k]+=1
print()
for f,c in sorted(pf.items()): print(f"{f:34s}", dict(c))
