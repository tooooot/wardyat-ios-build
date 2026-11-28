#!/usr/bin/env python3
"""سجل أحداث «ثبات تجربه» كما وصل من الجهاز: python3 -I coach_events.py [عدد الأيام]"""
import json, sys, datetime, pathlib
tz = datetime.timezone(datetime.timedelta(hours=3)); d = pathlib.Path(__file__).resolve().parent.parent / 'data/alarmlog'
since = datetime.datetime.now(tz).timestamp() - 86400 * float(sys.argv[1] if len(sys.argv) > 1 else 2)
f = lambda ms: datetime.datetime.fromtimestamp(ms / 1000, tz).strftime('%m-%d %H:%M:%S')
for p in sorted(d.glob('*.json')):
    x = json.loads(p.read_text())
    if p.name.endswith('.status.json'): print('الحالة', f(x.pop('at')), x); continue
    for e in x:
        if e['t'] / 1000 >= since: print(f(e['t']), e['kind'], e['prayer'], e['r'] or 'rang', '(snooze)' if e['snooze'] else '')
