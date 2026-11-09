#!/usr/bin/env python3
"""تقرير استعمال الويب لثبات (لقرار إغلاقه): يكتب ملخصاً في سجل الدستور 1b74658b57. يعمل مرة واحدة بتاريخ محدد من cron."""
import json, os, sys, urllib.request, datetime
if len(sys.argv) > 1 and datetime.date.today().isoformat() != sys.argv[1]: sys.exit(0)
env = dict(l.strip().split('=', 1) for l in open('/root/dasatir/.env') if '=' in l and not l.startswith('#'))
try: h = json.load(open('/root/ayah-youm/data/web_hits.json'))
except Exception: h = {}
tot = {}
for d in h.values():
    for k, v in d.items(): tot[k] = tot.get(k, 0) + v
days = len(h)
msg = f'تقرير الويب ({days} يوماً مسجلاً): ' + ('لا زيارات من المتصفح؛ الإغلاق آمن غالباً، بانتظار موافقة المالك.' if not tot else f'زيارات من المتصفح: {tot} — راجع التفاصيل في data/web_hits.json قبل الإغلاق.')
r = urllib.request.Request('https://dasatir.wardyat.net/api/constitutions/1b74658b57/log', method='POST', data=json.dumps({'text': msg}, ensure_ascii=False).encode(), headers={'Authorization': 'Bearer ' + env['DASATIR_TOKEN'], 'User-Agent': 'curl/8.5.0', 'Content-Type': 'application/json'})
urllib.request.urlopen(r); print(msg)
