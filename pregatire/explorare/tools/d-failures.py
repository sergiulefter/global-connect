# D: rezumă eșecurile dintr-un raport vitest JSON. Rulare: python -I d-failures.py raport.json
import json, sys, re
sys.stdout.reconfigure(encoding="utf8")
r = json.load(open(sys.argv[1], encoding="utf8"))
root = "wt"
for f in r["testResults"]:
    name = f["name"].replace("\\", "/").split("/wt/")[-1]
    failed = [a for a in f["assertionResults"] if a["status"] == "failed"]
    if f["status"] == "failed" and not failed:
        print(f"[SUITE] {name}: {re.sub(r'\s+', ' ', (f.get('message') or ''))[:230]}")
    for a in failed:
        print(f"[TEST] {name} :: {a['fullName'][:120]} :: {re.sub(r'\s+', ' ', (a['failureMessages'] or [''])[0])[:170]}")
