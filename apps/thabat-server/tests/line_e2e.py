#!/usr/bin/env python3
"""مقطع اليوم (سطر) = جلسة واحدة وتسجيل واحد. خادم حقيقي على قاعدة مؤقتة؛ يُشغَّل على GitHub."""
import json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = ROOT + '/out/line'; os.makedirs(OUT, exist_ok=True)
B = 'http://127.0.0.1:3100'; FAILS = 0
def check(name, ok, detail=''):
    global FAILS; FAILS += 0 if ok else 1; print(('PASS ' if ok else 'FAIL ') + name, str(detail)[:300], flush=True)
tmp = tempfile.mkdtemp()
srv = subprocess.Popen(['node', ROOT + '/server/server.js'], env=dict(os.environ, DATA_DIR=tmp, PORT='3100', TEST_AUTH='1', WEB_OPEN='1'), stdout=open(OUT + '/server.log', 'w'), stderr=subprocess.STDOUT); time.sleep(2)
def call(path, body=None, sess=None, method=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers=h, method=method)))
INIT = """window.__fast=true;window.__plays=[];
window.Audio=class{constructor(s){this.src=s;this.duration=.05;this.readyState=4;this.playbackRate=1;this.currentTime=0}
 play(){window.__plays.push(String(this.src).replace(/^.*\\//,''));this._tm=setTimeout(()=>this.onended&&this.onended(),30);return Promise.resolve()} pause(){clearTimeout(this._tm)}};"""
try:
    SESS = call('/api/auth/test', {'ident': 'line-guardian'})['session']
    call('/api/v2/family', {'name': 'ت'}, SESS)
    me = call('/api/v2/self', {'name': 'أنا'}, SESS)['kidId']
    kid = call('/api/v2/kids', {'name': 'ولد', 'age': 10, 'start': 36}, SESS)['id']
    for k in (me, kid): call('/api/v2/kids/' + k, {'start': 36, 'memoType': 'lines', 'memoAmount': 1, 'repeats': 2}, SESS, 'PUT')
    state = lambda k: call('/api/v2/kids/' + k, sess=SESS)
    s = state(me); check('السطر = ثلاث آيات من يس', [p['key'] for p in s['passage']] == ['036001', '036002', '036003'], s['passage'])
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        def lesson(k, shot):
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar-SA', permissions=['microphone'])
            ctx.add_init_script(INIT + f"try{{localStorage.setItem('ayah_session','{SESS}')}}catch(e){{}}")
            pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(B + '/lesson/' + k); pg.click('text=ابدأ الدرس'); pg.wait_for_selector('.mpage .mw.f')
            n = pg.locator('.mpage .mw.f:not(.me)').count(); check(shot + ': كل كلمات السطر معلّمة', n == 6, n)
            pg.screenshot(path=f'{OUT}/{shot}_1_listen.png')
            pg.wait_for_selector('button:has-text("جاهز للتسميع"):not([disabled])', timeout=90000)
            plays = pg.evaluate('__plays'); a, b2, c = '036001.mp3', '036002.mp3', '036003.mp3'; check(shot + ': كل آية تُردَّد ثم تُلقَّن موصولة بما قبلها', plays == [a] * 4 + [b2] * 4 + [a, b2] * 4 + [c] * 4 + [b2, c] * 4, plays)
            pg.click('text=جاهز للتسميع'); pg.wait_for_selector('button.mic'); pg.wait_for_timeout(500)
            hidden = pg.locator('.mpage .mw.f.h:not(.me)').count(); check(shot + ': السطر كله مخفي في التسميع', hidden == 6, hidden)
            pg.screenshot(path=f'{OUT}/{shot}_2_recite.png')
            return ctx, pg, errs
        # أنا: تسجيل واحد ثم «أتقنتها»
        ctx, pg, errs = lesson(me, 'self')
        posts = []; pg.on('request', lambda r: r.method == 'POST' and posts.append(r.url.rsplit('/', 1)[-1]))
        pg.click('button.mic'); pg.wait_for_timeout(1500); pg.click('button.mic', force=True)
        pg.click('text=✓ أتقنتها'); pg.wait_for_selector('text=ما شاء الله', timeout=30000); pg.wait_for_timeout(800)
        s = state(me); check('تسجيل واحد رُفع', posts.count('relay') == 1, posts)
        check('ثلاث آيات حُفظت وتمّ هدف اليوم', s['todayCount'] == 3 and s['newToday'] and not s['pending'], (s['todayCount'], s['newToday'], s['pending']))
        check('لا أخطاء في الصفحة', not errs, errs); pg.screenshot(path=f'{OUT}/self_3_done.png'); ctx.close()
        # ولد: ينتظر أباه، وحكم واحد يشمل السطر؛ وأول آية كانت محفوظة قبل الجلسة
        call(f'/api/v2/kids/{kid}/result', {'key': '036001', 'kind': 'new', 'method': 'pending', 'score': 0}, SESS)
        ctx, pg, errs = lesson(kid, 'kid')
        pg.click('button.mic'); pg.wait_for_timeout(1500); pg.click('button.mic', force=True)
        pg.click('text=أرسلتها لأبي'); pg.wait_for_selector('text=ينتظر أبوك', timeout=30000)
        s = state(kid); check('الولد: حُفظت الباقيتان فقط', s['todayCount'] == 3 and len(s['pending']) == 3, (s['todayCount'], len(s['pending'])))
        s = call(f'/api/v2/kids/{kid}/confirm', {'sid': s['pending'][-1]['sid'], 'ok': True}, SESS)
        check('حكم الأب على تسجيل السطر يشمل آياته', len(s['pending']) == 1, s['pending'])   # يبقى ما أُرسل قبله منفرداً
        check('لا أخطاء في صفحة الولد', not errs, errs); ctx.close()
        one = call('/api/v2/kids', {'name': 'ثان', 'age': 10, 'start': 36}, SESS)['id']
        call('/api/v2/kids/' + one, {'start': 36, 'memoType': 'ayat', 'memoAmount': 1, 'repeats': 2}, SESS, 'PUT')
        call(f'/api/v2/kids/{one}/result', {'key': '036001', 'kind': 'new', 'method': 'voice', 'score': 1}, SESS)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar-SA', permissions=['microphone'])
        ctx.add_init_script(INIT + f"try{{localStorage.setItem('ayah_session','{SESS}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '/lesson/' + one + '?extra=1'); pg.click('text=ابدأ الدرس')
        pg.wait_for_selector('text=سمّع الآية السابقة'); pg.wait_for_timeout(800); pg.screenshot(path=f'{OUT}/link_1_warm.png')
        pg.click('text=سمّعتها ← الآية الجديدة'); pg.click('button:has-text("جاهز للتسميع"):not([disabled])', timeout=90000)
        pg.wait_for_selector('button.mic'); pg.click('button.mic'); pg.wait_for_timeout(1500); pg.click('button.mic', force=True)
        pg.evaluate('__plays.length=0'); pg.click('text=أرسلتها لأبي')
        pg.wait_for_selector('button:has-text("سمّعها من حفظك"):not([disabled])', timeout=60000); pg.screenshot(path=f'{OUT}/link_2_chain.png')
        pl = pg.evaluate('__plays'); check('الربط يشغّل السابقة ثم الجديدة موصولتين', pl[-8:] == ['036001.mp3', '036002.mp3'] * 4, pl)
        pg.click('text=سمّعها من حفظك'); pg.wait_for_selector('text=سمّع من أول الربط'); pg.click('text=سمّعتها ✓'); pg.wait_for_selector('text=ينتظر أبوك'); check('لا أخطاء في الربط', not errs, errs); ctx.close()
        # ربط طويل: تسع آيات محفوظة ثم العاشرة؛ الربط من مرساة نصف الصفحة، استماع وترديد مرة ثم تسميع
        far = call('/api/v2/kids', {'name': 'رابع', 'age': 10, 'start': 36}, SESS)['id']
        call('/api/v2/kids/' + far, {'start': 36, 'memoType': 'ayat', 'memoAmount': 1, 'repeats': 2}, SESS, 'PUT')
        for i in range(1, 10): call(f'/api/v2/kids/{far}/result', {'key': f'036{i:03d}', 'kind': 'new', 'method': 'voice', 'score': 1, 'extra': True}, SESS)
        st = state(far); nk = st['next']['key']; chain = [x['key'] for x in st['linkFrom'].get(nk, [])] + [nk]; print('chain', chain)
        check('الربط الطويل له سلسلة متصلة قبل الآية', len(chain) > 2 and chain == [f'036{i:03d}' for i in range(int(chain[0][3:]), 11)], chain)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar-SA', permissions=['microphone'])
        ctx.add_init_script(INIT + f"try{{localStorage.setItem('ayah_session','{SESS}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '/lesson/' + far + '?extra=1'); pg.click('text=ابدأ الدرس')
        pg.click('text=سمّعتها ← الآية الجديدة'); pg.click('button:has-text("جاهز للتسميع"):not([disabled])', timeout=90000)
        pg.wait_for_selector('button.mic'); pg.click('button.mic'); pg.wait_for_timeout(1500); pg.click('button.mic', force=True)
        pg.evaluate('__plays.length=0'); pg.click('text=أرسلتها لأبي')
        pg.wait_for_selector('button:has-text("سمّعها من حفظك"):not([disabled])', timeout=90000); pg.screenshot(path=f'{OUT}/half_1_chain.png')
        pl = pg.evaluate('__plays'); words = len(' '.join([x['t'] for x in st['linkFrom'][nk]] + [st['next']['t']]).split()); rep = 1 if words > 30 else 2
        check('السلسلة تُشغَّل كاملة (استماع ثم ترديد)', pl == [k + '.mp3' for k in chain] * (rep * 2), (words, pl))
        pg.click('text=سمّعها من حفظك'); pg.wait_for_selector('text=سمّع من أول الربط'); pg.wait_for_timeout(1000); pg.screenshot(path=f'{OUT}/half_2_recall.png')
        pg.click('text=سمّعتها ✓'); pg.wait_for_selector('text=ينتظر أبوك'); check('لا أخطاء في الربط الطويل', not errs, errs); ctx.close()
        before = state(one)['todayCount']
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar-SA', permissions=['microphone'])
        ctx.add_init_script(INIT + f"try{{localStorage.setItem('ayah_session','{SESS}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        posts = []; pg.on('request', lambda r: r.method == 'POST' and posts.append(r.url.rsplit('/', 1)[-1]))
        for turn in (1, 2):
            if turn == 1: pg.goto(B + '/lesson/' + one + '?kind=new&extra=1&test=1&quick=1'); pg.click('text=ابدأ الدرس')
            else: pg.click('text=أعد التجربة'); pg.click('text=ابدأ الدرس')
            pg.click('text=سمّعتها ← الآية الجديدة'); pg.click('button:has-text("جاهز للتسميع"):not([disabled])', timeout=90000)
            pg.wait_for_selector('button.mic'); pg.click('button.mic'); pg.wait_for_timeout(1500); pg.click('button.mic', force=True)
            pg.click('text=أرسلتها لأبي'); pg.click('button:has-text("سمّعها من حفظك"):not([disabled])', timeout=60000); pg.click('text=سمّعتها ✓')
            pg.wait_for_selector('text=انتهت التجربة'); check(f'التجربة {turn}: المسار كامل', True)
        check('التجربة لا تسجّل شيئاً', state(one)['todayCount'] == before and not [x for x in posts if x in ('result', 'relay', 'confirm')], (before, posts))
        check('لا أخطاء في التجربة', not errs, errs); ctx.close()
        ctx = b.new_context(locale='ar-SA', timezone_id='Asia/Riyadh'); pg = ctx.new_page(); pg.goto(B + '/app.html')
        pg.wait_for_function('window.Coach && window.BilalCalc && window.adhan', timeout=30000)
        P = pg.evaluate("Coach.plan(new Date(2026, 11, 1, 0, 0)).filter(x => x.extra.date === '2026-12-01').map(x => [x.extra.coach, x.extra.prayer || '', +x.at])")
        kid_src = open(ROOT + '/site/kid.html', encoding='utf-8').read()
        check('لا زر «انتهيت» في دور الولد، وتبقى الشاشة مضاءة', '✓ انتهيت' not in kid_src and 'keepAwake' in kid_src)
        N = [(p, t) for k, p, t in P if k == 'nudge']; P = [x for x in P if x[0] != 'nudge']
        ad = {p: t for k, p, t in P if k == 'adhan'}; M = 60000
        rel = {p: sorted((round((t - ad[p]) / M), k) for k, q, t in P if q == p) for p in ad}
        check('لكل صلاة: حصة قبل ١٠، أذان، سؤال بعد ساعة', len(rel) == 5 and all(v == [(-10, 'pre'), (0, 'adhan'), (60, 'coach2')] for v in rel.values()), rel)
        inside = [(k, p, round((t - a) / M)) for k, p, t in P if k in ('pre', 'coach2') for a in ad.values() if a <= t < a + 60 * M]
        check('لا شيء غير الأذان من الأذان إلى ساعة بعده', not inside, inside); ctx.close()
        quiet = [(p, t) for p, t in N for a in ad.values() if a - 10 * 60000 <= t < a + 60 * 60000]
        check('ملاحقة صامتة بعد الصلاة كل ٤٥ دقيقة، لا في وقت صلاة', len(N) >= 5 and not quiet, (len(N), quiet))
        b.close()
finally:
    srv.terminate()
sys.exit(1 if FAILS else 0)
