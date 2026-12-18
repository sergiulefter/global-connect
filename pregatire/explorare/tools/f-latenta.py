# Agent F: latența per tură din ieșirile trace.ts (out-*.txt): câmpurile ms și modelCalls.
# Rulare: python -I f-latenta.py out-a-cazuri1.txt out-a-cazuri2.txt ...
import json, sys, re, glob, statistics as st

def turns(path):
    txt = open(path, encoding="utf-8", errors="replace").read()
    dec = json.JSONDecoder()
    i = 0
    out = []
    while True:
        m = re.search(r"^\{\s*$", txt[i:], re.M)
        if not m: break
        j = i + m.start()
        try:
            obj, end = dec.raw_decode(txt, j)
        except Exception:
            i = j + 1; continue
        i = end
        if isinstance(obj, dict) and "question" in obj:
            out.append(obj)
    return out

files = sys.argv[1:] or sorted(glob.glob("out-*.txt"))
rows = []
for f in files:
    for t in turns(f):
        calls = t.get("modelCalls") or []
        rows.append(dict(file=f, q=t["question"], route=t.get("preModelRoute"), ms=t.get("ms"),
                         n=len(calls), cms=[c["ms"] for c in calls], statuses=[c.get("status") for c in calls]))

def stats(label, xs):
    if not xs: print(f"{label}: -"); return
    xs = sorted(xs)
    p = lambda q: xs[min(len(xs)-1, int(q*len(xs)))]
    print(f"{label}: n={len(xs)} min={xs[0]} med={int(st.median(xs))} p90={p(.9)} max={xs[-1]}")

print("turns", len(rows))
no_model = [r for r in rows if r["n"] == 0]
one = [r for r in rows if r["n"] == 1]
two = [r for r in rows if r["n"] >= 2]
print("fără model:", len(no_model), " un apel:", len(one), " două+ apeluri (retry):", len(two))
stats("tură fără model (ms)", [r["ms"] for r in no_model if r["ms"] is not None])
stats("tură cu 1 apel (ms)", [r["ms"] for r in one if r["ms"] is not None])
stats("tură cu 2 apeluri (ms)", [r["ms"] for r in two if r["ms"] is not None])
stats("un apel, doar modelul (ms)", [c for r in rows for c in r["cms"]])
stats("tură cu model, toate (ms)", [r["ms"] for r in rows if r["n"] and r["ms"] is not None])
# timp pierdut în retry: la turele cu 2 apeluri, primul apel
wasted = [r["cms"][0] for r in two]
stats("primul apel respins (ms)", wasted)
tot = sum(r["ms"] for r in rows if r["n"] and r["ms"] is not None)
print("fracția din timpul total al turelor cu model care e apel respins:", round(sum(wasted)/tot*100,1), "%" if tot else "")
print("fracția turelor cu model care au retry:", round(len(two)/max(1,len(one)+len(two))*100,1), "%")
for th in (4000, 6000, 10000, 20000, 30000, 90000):
    ms = [r["ms"] for r in rows if r["n"] and r["ms"] is not None]
    print(f"ture cu model peste {th} ms: {sum(1 for x in ms if x>th)} din {len(ms)}")
print("--- cele mai lente:")
for r in sorted(rows, key=lambda r: -(r["ms"] or 0))[:8]:
    print(r["ms"], r["cms"], r["file"], r["q"][:70])
print("--- statusuri non-200:", [(r["file"], r["statuses"]) for r in rows if any(s != 200 for s in r["statuses"])][:5])

print("--- ture cu eroare AI (ai_invalid_output):")
for f in files:
    for t in turns(f):
        if t.get("error"):
            print(t.get("ms"), [c["ms"] for c in t.get("modelCalls") or []], f, t["question"][:70])
