# D: aplică o variantă de „golire” a valorilor demo peste o COPIE a data/seed (nu peste repo).
# Rulare: python -I d-variants.py <dir-seed-copie> <varianta> [<dir-seed-original>]
# Variante (combinabile cu +): fees, budgets, calendar (unavailability+exclusivities), proposed, brands (brands+campanii), brandcats (brandCategories goale), all (fără brandcats), all2 (cu brandcats)
import json, sys, shutil, os
dst, variant = sys.argv[1], sys.argv[2]
src = sys.argv[3] if len(sys.argv) > 3 else None
if src:
    for f in os.listdir(src):
        if f.endswith(".json"): shutil.copy(os.path.join(src, f), os.path.join(dst, f))
rd = lambda n: json.load(open(os.path.join(dst, n + ".json"), encoding="utf8"))
def wr(n, v): json.dump(v, open(os.path.join(dst, n + ".json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
v = {"fees", "budgets", "calendar", "proposed", "brands"} if variant.startswith("all") else set(variant.split("+"))
if variant == "all2": v.add("brandcats")
if "fees" in v:
    t = rd("talents")
    for x in t: x["fee"] = None
    wr("talents", t)
if "budgets" in v:
    p = rd("projects")
    for x in p: x["budget"] = None
    wr("projects", p)
if "calendar" in v:
    wr("unavailability", []); wr("exclusivities", [])
drop_prj = set()
if "proposed" in v: drop_prj |= {x["id"] for x in rd("projects") if x["status"] == "proposed"}
if "brands" in v:
    drop_prj |= {x["id"] for x in rd("projects") if x["type"] == "brand_campaign"}
    wr("brands", []); wr("brandAudiences", []); wr("exclusivities", [])
if "brandcats" in v: wr("brandCategories", [])
if drop_prj:
    wr("projects", [x for x in rd("projects") if x["id"] not in drop_prj])
    for n in ("projectTalents", "projectGenres", "projectAudiences", "projectPlatforms", "projectSkills", "projectRoles"):
        wr(n, [x for x in rd(n) if x["projectId"] not in drop_prj])
print("variant", variant, "dropped projects", len(drop_prj))
