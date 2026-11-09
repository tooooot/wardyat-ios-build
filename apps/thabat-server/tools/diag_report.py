#!/usr/bin/env python3 -I
"""تقرير تشخيص ثبات: python3 tools/diag_report.py [أيام] [--log]
--log: إن تكررت مشكلة على جهازين مختلفين يُضاف سطر في سجل دستور ثبات في دساتير."""
import json, sys, urllib.request, datetime
D = '/root/ayah-youm/.env'
env = dict(l.strip().split('=', 1) for l in open(D) if '=' in l and not l.startswith('#'))
days = next((a for a in sys.argv[1:] if a.isdigit()), '14')
r = urllib.request.Request('https://thabat.wardyat.net/api/diag/summary?days=' + days, headers={'X-Diag-Token': env['DIAG_TOKEN'], 'User-Agent': 'curl/8.5.0'})
d = json.load(urllib.request.urlopen(r))
ts = lambda ms: datetime.datetime.fromtimestamp(ms / 1000).strftime('%m-%d %H:%M')
print(f"أجهزة آخر {d['days']} يوماً: {len(d['devices'])}")
for x in d['devices']:
    i = x['info']
    print(f"\n[{x['status']}] {i.get('model') or '?'} · {'أندرويد/آيفون' if i.get('native') else 'متصفح'} {i.get('os','')} · تطبيق {i.get('app','')} · آخر ظهور {ts(x['last'])} · {x['reports']} تقرير")
    for k, n in x['kinds'].items():
        if k != 'ping': print(f"   - {k} ×{n}: " + ' | '.join(x['samples'].get(k, [])[:2]))
    if x['hard'] and x['lastSteps']: print('   آخر خطوات: ' + ' ← '.join(s['x'] or s['a'] for s in x['lastSteps'][-8:]))
hardd = sorted((x['info'].get('model') or '?', tuple(x['hard'])) for x in d['devices'] if x['hard'])
if d['recurring'] or hardd:
    print('\n⚠ ما يستدعي الانتباه:' if hardd else '')
    for g in d['recurring']: print(f"   {g['kind']}: " + ', '.join(g['devices']))
    sig = json.dumps([sorted((g['kind'], sorted(g['devices'])) for g in d['recurring']), hardd], ensure_ascii=False)
    SF = '/root/ayah-youm/data/diag_last.json'
    try: last = open(SF).read()
    except Exception: last = ''
    if '--log' in sys.argv and sig == last: print('لا جديد منذ آخر تسجيل في الدستور')
    elif '--log' in sys.argv:
        open(SF, 'w').write(sig)
        tok = [l.split('=', 1)[1].strip() for l in open('/root/dasatir/.env') if l.startswith('DASATIR_TOKEN')][0]
        t = 'تشخيص آلي — ' + ('تكرّرت على أجهزة مختلفة: ' + '؛ '.join(f"{g['kind']} ({len(g['devices'])} أجهزة)" for g in d['recurring']) + '. ' if d['recurring'] else '') + 'أعطال بالجهاز: ' + '؛ '.join(f"{m}: {'،'.join(k)}" for m, k in hardd)
        q = urllib.request.Request('https://dasatir.wardyat.net/api/constitutions/1b74658b57/log', method='POST', data=json.dumps({'type': 'تشخيص', 'text': t}).encode(), headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json', 'User-Agent': 'curl/8.5.0'})
        urllib.request.urlopen(q); print('أُضيف إلى سجل الدستور')
else:
    print('\nلا مشكلة متكررة على جهازين.')
    if '--log' in sys.argv:
        try: open('/root/ayah-youm/data/diag_last.json', 'w').write('[]')
        except Exception: pass
