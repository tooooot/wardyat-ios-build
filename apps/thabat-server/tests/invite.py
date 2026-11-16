#!/usr/bin/env python3
"""اختبار روابط الدعوة: (أ) الويب مغلق: صفحة التحميل تعرف المدعو؛ (ب) داخل التطبيق: يتعرف على المدعو ويربطه بأقل عدد خطوات.
خادمان حقيقيان على قاعدتين مؤقتتين: مغلق (الافتراضي) ومفتوح WEB_OPEN=1 لمحاكاة واجهة التطبيق المضمّنة."""
import json, os, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'invite'); os.makedirs(OUT, exist_ok=True)
RES = []; FAILS = []
def check(n, ok, info=''):
    RES.append((n, bool(ok), str(info)[:200])); print(('PASS ' if ok else 'FAIL ') + n, '' if ok else info)
    if not ok: FAILS.append(n)
def start(extra):
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); B = f'http://127.0.0.1:{port}'
    p = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(port), 'DATA_DIR': tempfile.mkdtemp(), 'ORIGIN': B, 'TEST_AUTH': '1', 'GOOGLE_CLIENT_ID': 'g', 'GOOGLE_CLIENT_SECRET': 's', 'APPLE_SERVICE_ID': 'a', 'APPLE_TEAM_ID': 't', 'APPLE_KEY_ID': 'k', 'APPLE_PRIVATE_KEY': 'x', **extra})
    for _ in range(50):
        try: urllib.request.urlopen(B + '/healthz'); break
        except Exception: time.sleep(.2)
    return p, B
def api(B, path, body=None, sess=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    try: return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=h)))
    except urllib.error.HTTPError as e: return {'_status': e.code}
def seed(B, tag):
    dad = api(B, '/api/auth/test', {'ident': 'dad-' + tag})['session']
    f = api(B, '/api/v2/family', {'name': 'آل الاختبار'}, dad)
    k = api(B, '/api/v2/kids', {'name': 'سلمان', 'age': 9, 'start': 114}, dad)
    return dad, k, k['invite']['url'].split('/i/')[1]
closed, BC = start({}); opened, BO = start({'WEB_OPEN': '1'})
try:
    dadC, kC, tokC = seed(BC, 'c'); dadO, kO, tokO = seed(BO, 'o')
    check('تجهيز: رمز الدعوة ظهر', bool(tokC) and bool(tokO))
    with sync_playwright() as p:
        b = p.chromium.launch()
        def page(ua='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', sess=None):
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, user_agent=ua, locale='ar-SA')
            if sess: ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{sess}')}}catch(e){{}}")
            pg_ = ctx.new_page(); _g = pg_.goto
            pg_.goto = lambda url, **kw: _g(url, **{'wait_until': 'commit', **kw})   # صفحة الدعوة تحوّل تلقائياً إلى thabat:// أو intent:// على الجوال فلا ينتهي «load»
            return pg_
        # أ) الويب مغلق
        pg = page(); pg.goto(BC + '/i/' + tokC); pg.wait_for_function("document.getElementById('t').textContent.includes('سلمان')", timeout=8000)
        check('صفحة الدعوة (أندرويد): تعرّفت على المدعو باسمه', 'سلمان' in pg.inner_text('#t'))
        vis = lambda sel: pg.locator(sel).is_visible()
        check('أندرويد: زر «افتح في التطبيق» ثم Play، بلا TestFlight', vis('#o') and vis('#a') and not vis('#i'))
        check('زر الفتح يشير إلى thabat://i/<الرمز>', pg.get_attribute('#o', 'href') == f'thabat://i/{tokC}')
        check('لا مسار للويب في الصفحة', pg.locator('a[href*="web=1"]').count() == 0); pg.screenshot(path=OUT + '/a_android.png')
        pg = page('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'); pg.goto(BC + '/i/' + tokC); pg.wait_for_function("document.getElementById('t').textContent.includes('سلمان')")
        check('آيفون: «افتح في التطبيق» وTestFlight، بلا Play', pg.locator('#o').is_visible() and pg.locator('#i').is_visible() and not pg.locator('#a').is_visible())
        pg = page(); pg.goto(BC + '/i/bad-token'); pg.wait_for_function("document.getElementById('t').textContent.includes('غير صالحة')", timeout=8000)
        check('رمز خاطئ: رسالة واضحة وتختفي الأزرار', not pg.locator('.b').first.is_visible())
        for path in ('/app', '/', '/lesson/abc', f'/i/{tokC}?web=1'):
            pg = page(); pg.goto(BC + path); pg.wait_for_selector('.c')
            check(f'الويب مغلق: {path} يعرض صفحة التحميل لا التطبيق', pg.locator('#a').count() == 1 and pg.locator('.tabbar,.signin').count() == 0)
        # ب) داخل التطبيق (واجهة مضمّنة)
        pg = page(); taps = 0; pg.goto(BO + '/i/' + tokO + '?web=1'); pg.wait_for_selector('.invitehero', timeout=10000)
        h = pg.inner_text('.invitehero'); check('داخل التطبيق: شاشة الدخول تعرف المدعو والعائلة', 'سلمان' in h and 'آل الاختبار' in h)
        check('الدخول يحتاج ضغطة واحدة: Google أو Apple', pg.locator('.btn.google').count() == 1 and pg.locator('.sheetcard .btn').count() <= 2 and pg.locator('.signin .btn').count() <= 3)
        with pg.expect_request(lambda r: '/auth/start/google' in r.url, timeout=8000):
            pg.locator('.btn.google').click(); taps += 1
        check('ضغطة Google تبدأ الدخول مباشرة (خطوة واحدة قبل شاشة جوجل)', taps == 1)
        kid = api(BO, '/api/auth/test', {'ident': 'kid-o'})['session']
        pg = page(sess=kid); pg.goto(BO + '/i/' + tokO + '?web=1'); pg.wait_for_selector('.tabbar', timeout=15000)
        check('مسجّل الدخول يفتح الرابط: يرتبط تلقائياً بصفر ضغطات ويصل ليومه', pg.locator('.tabbar .tab').count() == 3)
        check('التطبيق يخاطبه باسمه', 'سلمان' in pg.inner_text('body'), pg.inner_text('.hero')[:80])
        pg.goto(BO + '/i/' + tokO + '?web=1'); pg.wait_for_selector('.tabbar', timeout=15000); check('إعادة فتح دعوته نفسها لا تفشل', pg.locator('.tabbar').count() == 1)
        pg = page(sess=api(BO, '/api/auth/test', {'ident': 'kid-other'})['session']); pg.goto(BO + '/i/' + tokO + '?web=1'); pg.wait_for_selector('.empty', timeout=10000)
        check('حساب آخر على دعوة مستخدمة: رسالة «الدعوة مستخدمة»', 'مستخدمة' in pg.inner_text('.empty'))
        pg = page(sess=dadO); pg.goto(BO + '/i/' + tokO + '?web=1'); pg.wait_for_selector('.empty', timeout=10000)
        check('الأب يفتح دعوة ابنه: رسالة «حساب أب/أم» لا خلط', 'أب/أم' in pg.inner_text('.empty'))
        pg = page(); pg.goto(BO + '/i/bad?web=1'); pg.wait_for_selector('.empty', timeout=10000); check('رمز خاطئ داخل التطبيق: رسالة', 'غير صالحة' in pg.inner_text('.empty'))
        # ج) الربط المؤجّل: بصمة الصفحة ← مطابقة التطبيق بعد التثبيت
        dadM, kM, tokM = seed(BC, 'm')
        ua = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
        ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2.625, user_agent=ua, locale='ar-SA', timezone_id='Asia/Riyadh'); pg = ctx.new_page()
        pg.goto(BC + '/i/' + tokM, wait_until='commit'); pg.wait_for_function("document.getElementById('t').textContent.includes('سلمان')"); pg.wait_for_timeout(600)
        fp = pg.evaluate("(()=>{var ua=navigator.userAgent;return {plat:'android',model:(ua.match(/Android [\\d.]+; ([^;)]+)/)||[])[1]||'',os:((ua.match(/(?:OS|Android) (\\d+)/)||[])[1])||'',scr:screen.width+'x'+screen.height+'@'+(window.devicePixelRatio||1),lang:navigator.language||'',tz:Intl.DateTimeFormat().resolvedOptions().timeZone||''}})()")
        r = api(BC, '/api/v2/invite-match', {'fp': fp}); check('المطابقة: نفس الجهاز يجد دعوته بالاسم', [x['kid'] for x in r.get('matches', [])] == ['سلمان'], r)
        other = dict(fp, scr='360x800@3'); check('جهاز مختلف (شاشة أخرى) لا يطابق', api(BC, '/api/v2/invite-match', {'fp': other}).get('matches') == [])
        check('طراز أندرويد مختلف لا يطابق', api(BC, '/api/v2/invite-match', {'fp': dict(fp, model='Pixel 7')}).get('matches') == [])
        c = api(BC, '/api/v2/invite-match/claim', {'mid': r['matches'][0]['mid']}); check('التأكيد يسلّم رمز الدعوة', c.get('token') == tokM, c)
        check('المطابقة تُستهلك مرة واحدة', api(BC, '/api/v2/invite-match/claim', {'mid': r['matches'][0]['mid']}).get('_status') == 404)
        check('بعد الاستهلاك لا تظهر مرة ثانية', api(BC, '/api/v2/invite-match', {'fp': fp}).get('matches') == [])
        check('لا رمز خاطئ يُسجَّل', api(BC, '/api/v2/invite-hint', {'token': 'nope', 'fp': fp}).get('_status') == 404)
        # App Clip: التسجيل بمعرّف المورّد يطابق بدقة بلا بصمة
        dadV, kV, tokV = seed(BC, 'v'); vid = '8F2C1B9A-1234-4ABC-9DEF-0123456789AB'
        r = api(BC, '/api/v2/invite-hint', {'token': tokV, 'vid': vid, 'fp': {'plat': 'ios'}}); check('App Clip: تسجيل الدعوة بمعرّف المورّد', r.get('ok') is True, r)
        m = api(BC, '/api/v2/invite-match', {'vid': vid, 'fp': {'plat': 'ios', 'scr': '390x844@3', 'lang': 'ar', 'tz': 'Asia/Riyadh'}}); check('التطبيق الكامل يطابق بالمعرّف نفسه', [x['kid'] for x in m.get('matches', [])] == ['سلمان'], m)
        check('معرّف آخر لا يطابق', api(BC, '/api/v2/invite-match', {'vid': '00000000-0000-0000-0000-000000000000', 'fp': {'plat': 'ios', 'scr': '390x844@3', 'lang': 'ar', 'tz': 'Asia/Riyadh'}}).get('matches') == [])
        check('معرّف مشوّه يُرفض', api(BC, '/api/v2/invite-hint', {'token': tokV, 'vid': 'x', 'fp': {}}).get('_status') == 400)
        aasa = json.load(urllib.request.urlopen(BC + '/.well-known/apple-app-site-association')); check('AASA يعلن App Clip', any(x.endswith('.net.wardyat.thabat.Clip') for x in aasa.get('appclips', {}).get('apps', [])), aasa)
        check('المطابقة بالمعرّف دقيقة (exact): التطبيق يتخطى السؤال', m.get('exact') is True, m)
        fpm = api(BC, '/api/v2/invite-match', {'fp': fp}); check('المطابقة بالبصمة غير دقيقة: تبقى تأكيد الاسم', fpm.get('exact') in (False, None), fpm)
        # الدخول: صفحة نجاح تفتح التطبيق فوراً بلا انتظار
        pg = page(); pg.goto(BO + '/app?web=1'); pg.evaluate("localStorage.setItem('ayah_kind','student')"); pg.goto(BO + '/app?web=1'); pg.wait_for_selector('.signin', timeout=10000)
        check('جهاز ابن معروف: يصل مباشرة إلى الدخول بلا سؤال «أب أم ابن؟»', 'من أنت' not in pg.inner_text('body') and pg.locator('.btn.google').count() == 1, pg.inner_text('body')[:120])
        pg = page(); pg.goto(BO + '/app?web=1'); pg.wait_for_selector('.signin'); check('جهاز جديد بلا دعوة: دخول الأب مباشرة (ضغطة واحدة) وفيه رابط «أنا ابن»', 'من أنت' not in pg.inner_text('body') and pg.locator('.btn.google').count() == 1 and 'أنا ابن' in pg.inner_text('body'))
        # لصق الرابط يدوياً داخل التطبيق
        pg = page(); pg.goto(BO + '/app?web=1'); pg.wait_for_selector('.sheetcard', timeout=10000)
        pg.get_by_text('أنا ابن / وصلتني دعوة').click(); pg.get_by_text('وصلتني دعوة', exact=True).click(); pg.wait_for_selector('input', timeout=5000); pg.fill('input', 'انسخ هذا: https://thabat.wardyat.net/i/' + tokO + ' شكراً')
        pg.get_by_text('متابعة', exact=True).last.click(); pg.wait_for_selector('.invitehero', timeout=10000)
        check('لصق رابط الدعوة يدوياً يتعرف على المدعو', 'سلمان' in pg.inner_text('.invitehero'))
        pg = page(); pg.goto(BO + '/app?web=1'); pg.wait_for_selector('.sheetcard'); pg.get_by_text('أنا ابن / وصلتني دعوة').click(); pg.get_by_text('وصلتني دعوة', exact=True).click(); pg.fill('input', 'نص عادي'); pg.get_by_text('متابعة', exact=True).last.click(); pg.wait_for_timeout(500)
        check('نص ليس رابط دعوة: رسالة واضحة', 'ليس رابط دعوة' in pg.inner_text('body'))
        b.close()
finally:
    closed.terminate(); opened.terminate()
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, 'invite.md'), 'w').write('\n'.join(f"- {'✅' if ok else '❌'} {n} {i if not ok else ''}" for n, ok, i in RES))
print(f'\n{len(RES) - len(FAILS)}/{len(RES)} نجح'); sys.exit(1 if FAILS else 0)
