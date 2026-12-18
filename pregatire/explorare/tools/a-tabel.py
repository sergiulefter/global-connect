# Agent A: tabel compact al turelor din out-a-*.txt. Rulare: python -I a-tabel.py
import json, re, sys
sys.stdout.reconfigure(encoding='utf-8')
def short(q):
    if not q: return '—'
    keep = {k: v for k, v in q.items() if k not in ('unknownNames',)}
    s = json.dumps(keep, ensure_ascii=False)
    s = s.replace('"', '').replace('anchorType:', '').replace('anchorId:', '')
    return (s[:110] + '…') if len(s) > 110 else s
rows = []
for f in ['out-a-cazuri1.txt', 'out-a-cazuri2.txt', 'out-a-cazuri3.txt']:
    s = open(f, encoding='utf8').read()
    conv = 0
    for part in s.split('======== conversație ========')[1:]:
        conv += 1
        for b in re.split(r'\n(?=\{\n)', part):
            b = b.strip()
            if not b.startswith('{'): continue
            o = json.loads(b)
            route = o.get('clientFollowUp') and 'client:' + o['clientFollowUp'] or o.get('preModelRoute') or ('model×%d' % len(o.get('modelCalls', [])))
            w = [x for x in (o.get('warnings') or []) if x['code'] == 'out_of_scope']
            e = o.get('engine')
            if o.get('error'): res = 'AiError'
            elif w: res = 'refuz ' + (w[0]['params'].get('reason') or 'generic') + (' (' + o['refusedBy'] + ')' if o.get('refusedBy') else '')
            elif e and e.get('facts'): res = 'fapte: %d Talente' % e['facts']['count']
            elif e and e.get('projectFacts'): res = 'proiecte: %d credite' % e['projectFacts']['credits']
            elif e: res = '%s %d, top %s, %d egali sus' % (e['resultType'], e['total'], (e['opportunities'][0]['members'] + ' ' + str(e['opportunities'][0]['score'])) if e['opportunities'] else '-', e['tiesAtTop'])
            else: res = '—'
            rows.append((f[6:-4], conv, o['question'], route, short(o.get('query')) if not o.get('clientFollowUp') else '—', res, o.get('ms')))
print('| Fișier/conv | Întrebare | Rută | Query (câmpuri nedefault) | Rezultat | ms |')
print('|---|---|---|---|---|---|')
for r in rows:
    print('| %s/%d | %s | %s | `%s` | %s | %s |' % (r[0], r[1], r[2], r[3], r[4].replace('|', '/'), r[5].replace('|', '/'), r[6] if r[6] is not None else ''))
