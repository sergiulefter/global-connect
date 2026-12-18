# D: fișier -> număr de teste picate, dintr-un raport vitest JSON
import json, sys
sys.stdout.reconfigure(encoding="utf8")
r = json.load(open(sys.argv[1], encoding="utf8"))
tot = 0
for f in sorted(r["testResults"], key=lambda f: f["name"]):
    n = sum(1 for a in f["assertionResults"] if a["status"] == "failed")
    if n or f["status"] == "failed":
        tot += n; print(n, f["name"].replace("\\", "/").split("/wt/")[-1])
print("total", tot)
