# D: diferențe seed vs Neon, pe tabele. Rulare: python -I d-diff.py seed.json neon.json
import json, sys
seed = json.load(open(sys.argv[1], encoding="utf8"))["data"]
neon = json.load(open(sys.argv[2], encoding="utf8"))["data"]
KEYS = {
 "divisions":["id"],"genres":["id"],"audienceSegments":["id"],"skills":["id"],"brandCategories":["id"],
 "talents":["id"],"talentGenres":["talentId","genreId"],"talentAudiences":["talentId","segmentId"],
 "talentSkills":["talentId","skillId"],"talentRoles":["talentId","role"],"talentPlatforms":["talentId","platform"],
 "unavailability":["id"],"exclusivities":["id"],"restrictions":["id"],"brands":["id"],"brandAudiences":["brandId","segmentId"],
 "projects":["id"],"projectTalents":["projectId","talentId","role"],"projectGenres":["projectId","genreId"],
 "projectAudiences":["projectId","segmentId"],"projectPlatforms":["projectId","platform"],
 "projectSkills":["projectId","skillId"],"projectRoles":["projectId","role"],
}
for t, ks in KEYS.items():
    a = {tuple(r[k] for k in ks): r for r in seed[t]}
    b = {tuple(r[k] for k in ks): r for r in neon[t]}
    add = [k for k in b if k not in a]; rem = [k for k in a if k not in b]
    mod = []
    for k in a:
        if k in b and a[k] != b[k]:
            diffs = {f: (a[k].get(f), b[k].get(f)) for f in set(a[k]) | set(b[k]) if a[k].get(f) != b[k].get(f)}
            mod.append((k, diffs))
    print(f"{t}: seed={len(a)} neon={len(b)} +{len(add)} -{len(rem)} ~{len(mod)}")
    if add: print("   ADD:", add[:15])
    if rem: print("   REM:", rem[:15])
    fields = {}
    for k, d in mod:
        for f in d: fields[f] = fields.get(f, 0) + 1
    if mod: print("   MOD fields:", fields)
    for k, d in mod[:8]: print("   MOD", k, {f: (str(v[0])[:60], str(v[1])[:60]) for f, v in d.items()})
