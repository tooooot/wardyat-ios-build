#!/usr/bin/env python3
"""البوابة: gate.py base.json cand.json → يطبع جدول مقارنة لكل عنصر ويرفض (خروج 1) عند تراجع:
 - وسيط الأخضر أقل من الأساس بأكثر من 5 نقاط
 - نسبة التشغيلات التي بها تعليق (إعادة جلسة أو فجوة>8ث) أعلى من الأساس بأكثر من 15 نقطة
 - نسبة الإتمام أقل من الأساس.
التشغيلات المهمَلة: الإحماء، وأي تشغيل بصفر أحداث (عيب بيئة لا تطبيق)."""
import json, sys, statistics as S
def load(p):
    d = {}
    for r in json.load(open(p)):
        if r.get('warmup') or not r['events']: continue
        d.setdefault(r['item'], []).append(r)
    return d
def agg(rs):
    g = [r['green'] for r in rs]
    st = sum(1 for r in rs if r['stall_restarts'] or r['max_gap'] > 8) * 100 / len(rs)
    return dict(n=len(rs), green=S.median(g), gmin=min(g), stall=st, done=sum(r['done'] for r in rs) * 100 / len(rs))
B, C = load(sys.argv[1]), load(sys.argv[2]); bad = []
print(f"{'عنصر':14}{'ن':>3} {'أخضر(وسيط)':>12} {'أدنى':>6} {'تعليق%':>8} {'إتمام%':>8}")
for k in sorted(set(B) & set(C)):
    b, c = agg(B[k]), agg(C[k])
    print(f"{k:14}{b['n']:>3}→{c['n']:<2}{b['green']:>7.0f}→{c['green']:<4.0f}{b['gmin']:>4.0f}→{c['gmin']:<3.0f}{b['stall']:>5.0f}→{c['stall']:<3.0f}{b['done']:>5.0f}→{c['done']:<3.0f}")
    if c['green'] < b['green'] - 5: bad.append(f'{k}: الأخضر نزل')
    if c['stall'] > b['stall'] + 15: bad.append(f'{k}: التعليق زاد')
    if c['done'] < b['done']: bad.append(f'{k}: الإتمام نزل')
print('النتيجة:', 'مرفوض — ' + '؛ '.join(bad) if bad else 'مقبول')
sys.exit(1 if bad else 0)
