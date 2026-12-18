# Rezumă ieșirea lui trace.ts. Rulare: python -I pregatire/explorare/tools/rezumat.py <fisier.txt>
import json, re, sys
sys.stdout.reconfigure(encoding="utf-8")
s = open(sys.argv[1], encoding='utf8').read()
for b in re.split(r'\n(?=\{\n)', s):
    b = b.strip().split('\n======')[0]
    if not b.startswith('{\n'):
        if b and 'npm notice' not in b: print(b[:200])
        continue
    try: o = json.loads(b)
    except Exception as e: print('PARSE', e, b[:300]); continue
    print('Q:', o['question'])
    print('  route:', o.get('preModelRoute') or o.get('clientFollowUp') or 'MODEL', '| ms', o.get('ms'), '| refusedBy', o.get('refusedBy'), '| warnings', json.dumps(o.get('warnings'), ensure_ascii=False))
    if o.get('current'): print('  current:', json.dumps(o['current'], ensure_ascii=False)[:300])
    for m in o.get('modelCalls', []): print('  model', m['ms'], 'ms:', m['output'][:500].replace('\n', ' '))
    print('  query:', json.dumps(o.get('query'), ensure_ascii=False)[:600])
    e = o.get('engine')
    if e:
        print('  engine:', e['intent'], e['resultType'], '| anchor', e['anchor'], '| total', e['total'], '| ties@top', e['tiesAtTop'], '| hidden', e['hidden'], '| facts', json.dumps(e.get('facts'), ensure_ascii=False)[:400], '| projectFacts', e.get('projectFacts'))
        for op in e['opportunities'][:5]: print('    ', op['score'], op['members'], '|', op['reasons'], '| risks', op['risks'], '| unknowns', op['unknowns'], '| proj', op.get('project'))
    if o.get('engineError'): print('  ENGINE ERROR', o['engineError'])
    if o.get('error'): print('  ERROR', o['error'][:600])
