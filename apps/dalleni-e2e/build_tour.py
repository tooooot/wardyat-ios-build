#!/usr/bin/env python3
# يركّب جولة الغلاف الجديد من e2e.py: ترويسته (البيانات الوهمية والخادم وأدوات المتصفح) + جولة الأدوار + ذيله (التشغيل والنتائج).
# الاستعمال: python3 build_tour.py <e2e.py> <خروج.py>
import sys
src = open(sys.argv[1]).read()
head = src[:src.index("@test('N1'")]
tail = src[src.index('results = []'):]
head = head.replace("self.pg.goto(H + '/', wait_until='load', timeout=90000)", "self.pg.goto(H + '/?shell=2', wait_until='load', timeout=90000)")
assert '?shell=2' in head
tour = r'''
TABS = {
    'cust': ['الرئيسية', 'طلباتي', 'الرسائل', 'ملفي'],
    'tech': ['الرئيسية', 'الطلبات', 'المالية', 'الرسائل', 'فريقي', 'ملفي'],
    'shop': ['الطلبات', 'المالية', 'الرسائل', 'فريقي', 'ملفي'],
    'sup': ['الطلبات', 'الرسائل', 'فريقي', 'ملفي'],
    'own': ['الطلبات', 'المالية', 'الرسائل', 'فريقي', 'ملفي'],
    'est': ['الطلبات', 'عمالي', 'الرسائل', 'ملفي'],
    'cust0': ['الرئيسية'],
}
TOKEN = {'tech': 'tw', 'shop': 'tshop', 'sup': 'tsup', 'own': 'towner', 'est': 'test'}


def tour(role):
    def fn(t):
        if role == 'cust':
            tok, S['cid'] = register('0500000777', 'سعد العميل')
            try_request(tok)
        elif role == 'cust0':
            tok, S['cid0'] = register('0500000888', 'منى الجديدة')   # عميل بلا طلبات: لقطة الرئيسية الفارغة
        else:
            tok = TOKEN[role]
        t.open(tok)
        t.pg.on('console', lambda m: print('CONSOLE', role, m.type, m.text[:600].replace(chr(10), ' | '), flush=True) if m.type in ('error', 'warning') else None)
        t.pg.on('response', lambda r: print('RESP', role, r.status, r.url[-50:], (r.text()[:700] if ('worker/statement' in r.url or r.url.endswith('/api/me')) else ''), flush=True) if ('worker/statement' in r.url or r.url.endswith('/api/me')) else None)
        t.pg.on('pageerror', lambda e: print('PAGEERR', role, str(e)[:600], flush=True))
        t.wait(3000)
        _d = t.find('شكراً', scroll=False)
        if _d:
            t.click(_d['x'], _d['y'])
        t.shot('الشاشة الأولى')
        notes = []
        for label in TABS[role][1:] if role not in ('cust', 'tech') else TABS[role][1:]:
            try:
                print('TAB', role, label, flush=True)
                t.tap(label)
                t.wait(2500)
                _d = t.find('شكراً', scroll=False)
                if _d:
                    t.click(_d['x'], _d['y'])
                t.shot(label)
                if label == 'ملفي':
                    open(os.path.join(OUT, role + '-prof-nodes.txt'), 'w').write('\n'.join('%d,%d %s' % (n['x'], n['y'], n['t']) for n in t.nodes()))
                if label in ('طلباتي', 'الطلبات') and role in ('cust', 'tech'):
                    n = t.find('مكيف', scroll=False)
                    if n:
                        t.click(n['x'], n['y'])
                        t.wait(2500)
                        t.shot(label + ' ← الطلب كمحادثة')
                        t.pg.go_back()
                        t.wait(1500)
            except Exception as e:
                notes.append('%s: %s' % (label, str(e)[:80]))
        if notes:
            print('ملاحظات', role, notes, flush=True)
    return fn


for _r, _t in [('cust', 'عميل'), ('tech', 'فني'), ('shop', 'محل'), ('sup', 'مشرف'), ('own', 'مالك'), ('est', 'مؤسسة'), ('cust0', 'عميل جديد')]:
    test('SH_' + _r, 'جولة الغلاف الجديد', _t, ['يفتح التطبيق بـ ?shell=2', 'يمر على كل التبويبات'], 'كل تبويب يظهر بصفحته الحقيقية')(tour(_r))

def ptour(role):
    def fn(t):
        if role == 'cust':
            tok, S['cid'] = register('0500000777', 'سعد العميل')
            try_request(tok)
        elif role == 'cust0':
            tok, S['cid0'] = register('0500000888', 'منى الجديدة')
        else:
            tok = TOKEN[role]
        t.open(tok)
        t.pg.on('pageerror', lambda e: print('PAGEERR', role, str(e)[:400], flush=True))
        t.pg.goto(H + '/?shell=3', wait_until='load', timeout=90000)
        t.wait(9000)
        _d = t.find('شكراً', scroll=False)
        if _d:
            t.click(_d['x'], _d['y'])
        fr = t.pg.frame_locator('iframe').first
        try:
            print('PRDBG', role, fr.locator('body').evaluate("() => JSON.stringify([location.href.slice(0,160), typeof APP, window.APP && APP.token.length, typeof GCD, JSON.stringify(GCD), document.scripts.length, document.body.innerHTML.includes('bind.js'), TH.length, TH[0] && TH[0].n])"), flush=True)
        except Exception as e:
            print('PRDBG ERR', role, str(e)[:200], flush=True)
        if role == 'tech':
            try:
                print('INVITE', fr.locator('body').evaluate("async () => { const r = await fetch(APP.api + '/api/worker/team/invites', {method:'POST', headers:{authorization:'Bearer '+APP.token,'content-type':'application/json'}, body: JSON.stringify({items:[{name:'أبو خالد',phone:'966500009921'},{name:'سعيد',phone:'966500009922'}]})}); return r.status + ' ' + (await r.text()).slice(0,120); }"), flush=True)
                t.pg.goto(H + '/?shell=3', wait_until='load', timeout=90000); t.wait(9000)
                fr = t.pg.frame_locator('iframe').first
            except Exception as e:
                print('INVITE ERR', str(e)[:160], flush=True)
        t.shot('الشاشة الأولى')
        print('FRAMES', role, [f.url[-40:] for f in t.pg.frames], flush=True)
        for f in t.pg.frames:
            if 'trip.html' in f.url:
                print('FIRSTDBG', role, f.evaluate("() => JSON.stringify([S.P, !!RQ, RQ && RQ.status, typeof AP, AP && AP.role, S.al])"), flush=True)
        for label in TABS[role][1:]:
            try:
                fr.locator('.nav div', has_text=label).first.click(timeout=6000)
                t.wait(1800)
                t.shot(label)
                if label == 'المالية':
                    for f in t.pg.frames:
                        if 'trip.html' in f.url:
                            print('TRIPDBG', role, f.evaluate("() => { var r; try { r = typeof RD.st + ' keys=' + Object.keys(RD) + ' err=' + RD.err + ' derr=' + RD.derr + ' ' + String(JSON.stringify(RD.st)).slice(0, 200); pgInvReal(); } catch (e) { r += ' ERR ' + e.message; } return r; }"), flush=True)
            except Exception as e:
                print('ملاحظة', role, label, str(e)[:120], flush=True)
        if role == 'tech':
            def tripf():
                for f in t.pg.frames:
                    if 'trip.html' in f.url:
                        return f
            for nm, act in [('أسعاري', lambda: fr.locator('text=أسعاري').first.click(timeout=6000)),
                            ('محل-أقرب', lambda: fr.locator('text=محل أقرب لك').first.click(timeout=6000)),
                            ('سداد-العمولة', None)]:
                try:
                    t.pg.goto(H + '/?shell=3', wait_until='load', timeout=90000)
                    t.wait(9000)
                    fr = t.pg.frame_locator('iframe').first
                    if act is None:
                        fr.locator('.nav div', has_text='المالية').first.click(timeout=6000)
                        t.wait(2500)
                        tripf().locator('.btn', has_text='سدّدتُ العمولة').first.click(timeout=6000)
                    else:
                        fr.locator('.nav div', has_text='ملفي').first.click(timeout=6000)
                        t.wait(2500)
                        act()
                    t.wait(3500)
                    t.shot(nm)
                except Exception as e:
                    print('ملاحظة-وظيفة', nm, str(e)[:160], flush=True)
    return fn


for _r, _t in [('cust', 'عميل'), ('tech', 'فني'), ('shop', 'محل'), ('sup', 'مشرف'), ('own', 'مالك'), ('est', 'مؤسسة'), ('cust0', 'عميل جديد')]:
    test('PR_' + _r, 'جولة تطبيق البروتوتايب', _t, ['يفتح ?shell=3', 'يمر على التبويبات'], 'كل تبويب من البروتوتايب نفسه')(ptour(_r))


def oldtour(role):
    def fn(t):
        tok = TOKEN[role]
        t.open(tok)
        t.pg.goto(H + '/', wait_until='load', timeout=90000)
        t.pg.on('pageerror', lambda e: print('PAGEERR old', role, str(e)[:300], flush=True))
        t.wait(7000)
        _d = t.find('شكراً', scroll=False)
        if _d:
            t.click(_d['x'], _d['y'])
        t.wait(2000)
        t.shot('الرئيسية القديمة')
        for nm, lab in (('services', 'خدماتي'), ('earn', 'الأرباح')):
            f = t.find(lab, scroll=False)
            if f:
                t.click(f['x'], f['y']); t.wait(3500); t.shot('القديم: ' + lab)
            else:
                print('OLDDBG لا تبويب', lab, flush=True)
        t.pg.goto(H + '/?go=team', wait_until='load', timeout=90000)
        t.wait(9000)
        t.shot('الحملة القديمة')
    return fn


test('OLD_tech', 'الكود القديم: الحملة', 'فني', ['يفتح بلا ?shell', 'يفتح الحملة القديمة'], 'الحملة كما كانت في الكود القديم')(oldtour('tech'))


def ownold(t):
    tok = TOKEN['own']
    t.open(tok)
    t.pg.goto(H + '/', wait_until='load', timeout=90000)
    t.wait(9000)
    t.shot('المالك القديم: اليوم')
    for nm, x in (('الحملة', 290), ('الطلبات', 195), ('الرسائل', 117), ('الأشخاص', 40)):
        t.click(x, 795); t.wait(3500); t.shot('المالك القديم: ' + nm)


test('OLD_own', 'الكود القديم: المالك', 'مالك', ['يفتح بلا ?shell', 'يمر على الشريط'], 'شريط المالك كما في المتجر')(ownold)


def oldrole(role):
    def fn(t):
        tok = TOKEN[role] if role != 'cust' else register('0500000777', 'سعد العميل')[0]
        if role == 'cust':
            try_request(tok)
        t.open(tok)
        t.pg.goto(H + '/', wait_until='load', timeout=90000)
        t.wait(9000)
        _d = t.find('شكراً', scroll=False)
        if _d:
            t.click(_d['x'], _d['y'])
        t.shot('القديم: ' + role + ' الرئيسية')
        for i, x in enumerate((300, 215, 130, 45)):
            t.click(x, 795); t.wait(3500); t.shot('القديم: %s تبويب %d' % (role, i + 1))
    return fn


for _r, _t in [('cust', 'عميل'), ('shop', 'محل'), ('sup', 'مشرف'), ('est', 'مؤسسة')]:
    test('OLDR_' + _r, 'الكود القديم: ' + _t, _t, ['يفتح بلا ?shell', 'يمر على الشريط'], 'الشكل القديم')(oldrole(_r))
'''
open(sys.argv[2], 'w').write(head + tour + tail)
