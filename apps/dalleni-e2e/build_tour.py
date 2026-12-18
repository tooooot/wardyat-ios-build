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


LOGB = []


def act(t, label, cap, scroll=False):
    """يضغط زراً بنصه ويسجّل: وُجد؟ ماذا تغيّر على الشاشة؟ ثم يلتقط صورة"""
    try:
        before = set(n['t'] for n in t.nodes())
        n = t.find(label, scroll=scroll)
        if not n:
            LOGB.append('✗ %s — الزر غير موجود' % cap); print('ACT ✗', cap, flush=True); return False
        t.click(n['x'], n['y'], 3500)
        after = set(x['t'] for x in t.nodes())
        new = [x for x in after - before][:6]
        t.shot(cap)
        LOGB.append('✓ %s — ظهر: %s' % (cap, ' | '.join(new)[:160] or 'لا تغيّر ظاهر'))
        print('ACT ✓', cap, flush=True)
        return True
    except Exception as e:
        LOGB.append('✗ %s — خطأ %s' % (cap, str(e)[:80])); print('ACT ✗', cap, e, flush=True); return False


def ownbtn(t):
    # ١ الطلبات
    t.open('towner'); t.wait(2500)
    t.shot('المالك ١ الطلبات: البداية')
    act(t, 'جنّد فنياً', 'الطلبات: جنّد فنياً')
    t.open('towner'); act(t, 'العميل', 'الطلبات: العميل')
    t.open('towner'); act(t, 'مغلقة', 'الطلبات: شريحة مغلقة'); act(t, 'غير راضٍ', 'الطلبات: شريحة غير راضٍ'); act(t, 'الكل', 'الطلبات: شريحة الكل')
    t.open('towner'); act(t, 'الشكاوى', 'الطلبات: قسم الشكاوى')
    # ٢ المالية
    t.open('towner'); t.tap('المالية'); t.wait(2500)
    t.shot('المالك ٢ المالية: البداية')
    act(t, 'افتح الشاشة الكاملة', 'المالية: افتح الشاشة الكاملة')
    # ٣ الرسائل
    t.open('towner'); t.tap('الرسائل'); t.wait(2500)
    t.shot('المالك ٣ الرسائل: البداية')
    ns = [n for n in t.nodes() if 'راسلنا' in n['t'] or 'طلب' in n['t'] or 'دعم' in n['t']]
    if ns:
        t.click(ns[0]['x'], ns[0]['y'], 3500); t.shot('الرسائل: فتح محادثة')
        LOGB.append('✓ الرسائل: فتح أول محادثة (%s)' % ns[0]['t'][:40])
    else:
        LOGB.append('✗ الرسائل: لا محادثات ظاهرة في بيانات الاختبار')
    # ٤ فريقي
    t.open('towner'); t.tap('فريقي'); t.wait(3000)
    t.shot('المالك ٤ فريقي: الحملة')
    act(t, 'كل الأحياء', 'فريقي: كل الأحياء')
    t.open('towner'); t.tap('فريقي'); t.wait(2500); act(t, 'أضيف مشرفاً', 'فريقي: أضيف مشرفاً')
    t.open('towner'); t.tap('فريقي'); t.wait(2500); act(t, 'الأشخاص', 'فريقي: قسم الأشخاص')
    for seg in ('فنيون', 'محلات', 'عملاء', 'مشرفون'):
        act(t, seg, 'الأشخاص: ' + seg)
    # ٥ ملفي
    t.open('towner'); t.tap('ملفي'); t.wait(2500)
    t.shot('المالك ٥ ملفي: البداية')
    act(t, 'اجعله محل', 'ملفي: اجعله محل')
    t.open('towner'); t.tap('ملفي'); t.wait(2500); act(t, 'حساب الصرف', 'ملفي: حساب الصرف')
    t.open('towner'); t.tap('ملفي'); t.wait(2500); act(t, 'الإشعارات', 'ملفي: الإشعارات')
    t.open('towner'); t.tap('ملفي'); t.wait(2500); act(t, 'ما انربط', 'ملفي: ما انربط حسابي')
    t.open('towner'); t.tap('ملفي'); t.wait(2500); act(t, 'تسجيل الخروج', 'ملفي: تسجيل الخروج')
    open(os.path.join(OUT, 'own-actions.txt'), 'w').write('\n'.join(LOGB))
    print('\n'.join(LOGB), flush=True)


test('OWN_btn', 'أزرار المالك', 'مالك', ['يضغط أزرار كل تبويب'], 'كل زر يستجيب')(ownbtn)


def ownbtn2(t):
    LOGB.clear()
    fin0 = api('GET', '/api/admin/finance', token='towner')[1]
    LOGB.append('المالية قبل: مستحق %s · محصّل %s · حصة المنصة %s' % (fin0.get('dueFromWorkers'), fin0.get('collectedFromWorkers'), fin0.get('platformShare')))
    t.open('towner'); t.tap('المالية'); t.wait(2500)
    act(t, 'تذكير يدوي', 'المالية: تذكير يدوي')
    t.open('towner'); t.tap('المالية'); t.wait(2500)
    act(t, 'سوِّ ما وصل', 'المالية: سوِّ ما وصل')
    for lbl in ('تأكيد', 'نعم', 'سوِّ', 'حفظ'):
        n = t.find(lbl, scroll=False)
        if n and n['y'] > 300:
            t.click(n['x'], n['y'], 3000); t.shot('المالية: بعد ' + lbl); break
    fin1 = api('GET', '/api/admin/finance', token='towner')[1]
    LOGB.append('المالية بعد: مستحق %s · محصّل %s · حصة المنصة %s' % (fin1.get('dueFromWorkers'), fin1.get('collectedFromWorkers'), fin1.get('platformShare')))
    t.open('towner'); t.tap('المالية'); t.wait(2500); act(t, 'أضف', 'المالية: أضف حساب الفني')
    t.open('towner'); t.tap('فريقي'); t.wait(2500); t.tap('الأشخاص'); t.wait(2500)
    LOGB.append('عناصر الأشخاص: ' + ' | '.join(n['t'][:30] for n in t.nodes() if 90 < n['y'] < 330)[:700])
    t.shot('الأشخاص: البداية')
    t.open('towner'); t.tap('الرسائل'); t.wait(2500)
    LOGB.append('عناصر الرسائل: ' + ' | '.join(n['t'][:40] for n in t.nodes() if 90 < n['y'] < 700)[:400])
    open(os.path.join(OUT, 'own-actions2.txt'), 'w').write('\n'.join(LOGB))
    print('\n'.join(LOGB), flush=True)


test('OWN_btn2', 'أزرار المالك ٢', 'مالك', ['المالية والأشخاص'], 'الأزرار تعمل')(ownbtn2)
'''
open(sys.argv[2], 'w').write(head + tour + tail)
