#!/usr/bin/env python3
"""التطبيق الحقيقي بواجهته المضمّنة (مثل نسخة المتجر) على محاكي أندرويد، بعد أن يملأ السيناريو الأكبر العالم المعزول.
لكل دور: دخول بجلسته، كل تبويبات الشريط السفلي، فتح أول طلب وقروبه، الرسائل: فتح محادثة، كتابة وإرسال، إيموجي، مشبك صورة من معرض الجوال.
كل نقرة نقرة إصبع أصلية على الشاشة (لا click من JavaScript). الكتابة بلوحة المفاتيح. النتائج وفحوصها في out/result.json."""
import json, os, re, time, hashlib, urllib.request
from appium import webdriver
from appium.options.common import AppiumOptions
from appium.webdriver.common.appiumby import AppiumBy

APK = os.path.abspath(os.environ['APK']); PKG = 'net.wardyat.dalleni'
SEC = os.environ.get('LAB_SECRET_PLAIN', 'a' * 24); HOST = 'moallem.10.0.2.2.nip.io:8080'
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
res = {'steps': [], 'checks': []}
def log(*a): print(*a, flush=True); res['steps'].append(' '.join(str(x) for x in a)[:300])
def check(name, ok, info=''):
    res['checks'].append({'name': name, 'ok': bool(ok), 'info': str(info)[:200]}); log(('✔ ' if ok else '✘ ') + name, '|', str(info)[:160])

def lab_token(role):   # سكربت صفحة التجربة نفسه (الرمز + أعلام البداية)، يُنفَّذ داخل أصل التطبيق https://localhost
    rq = urllib.request.Request(f'http://127.0.0.1:8080/lab5/{SEC}/{role}', headers={'host': HOST})
    h = urllib.request.urlopen(rq, timeout=60).read().decode('utf-8', 'ignore')
    m = re.search(r'<script>(.*?)</script>', h, re.S)
    if not m or 'flutter.token' not in m.group(1): return None
    return 'localStorage.clear(); sessionStorage.clear(); ' + re.sub(r"location\.replace\('/[^']*'\)", "location.replace('https://localhost/')", m.group(1))

caps = {'platformName': 'android', 'appium:automationName': 'UiAutomator2', 'appium:app': APK, 'appium:autoGrantPermissions': True,
        'appium:newCommandTimeout': 900, 'appium:chromedriverAutodownload': True}
o = AppiumOptions(); o.load_capabilities(caps)
d = webdriver.Remote('http://127.0.0.1:4723', options=o)
n = 0
def shot(tag):
    global n; n += 1
    try: d.get_screenshot_as_file(f'{OUT}/{n:03d}_{tag}.png')
    except Exception as e: log('shot err', repr(e)[:80])
def web():
    t0 = time.time()
    while time.time() - t0 < 90:
        try:
            wv = [c for c in d.contexts if str(c).startswith('WEBVIEW_' + PKG)]
            if wv: d.switch_to.context(wv[-1]); return True
        except Exception: pass
        time.sleep(3)
    return False

# يبحث داخل كل الإطارات: بالنص، أو بالمحدد CSS، أو «أول بطاقة قابلة للضغط» في وسط الصفحة
FIND_JS = r"""
var want = arguments[0], mode = arguments[1], out = [];
function docs(dc, ox, oy) { out.push({ d: dc, ox: ox, oy: oy }); Array.prototype.forEach.call(dc.querySelectorAll('iframe'), function (f) { try { var r = f.getBoundingClientRect(); if (r.width > 0) docs(f.contentDocument, ox + r.x, oy + r.y); } catch (e) {} }); }
docs(document, 0, 0);
var best = null;
out.forEach(function (D) {
  var list = mode === 'css' ? D.d.querySelectorAll(want) : D.d.querySelectorAll('*');
  Array.prototype.forEach.call(list, function (e) {
    var r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6) return;
    var x = D.ox + r.x + r.width / 2, y = D.oy + r.y + r.height / 2; if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return;
    var cs = D.d.defaultView.getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return;
    if (mode === 'css') { if (!best) best = { x: x, y: y, l: 0 }; return; }
    var t = (e.innerText || '').replace(/\s+/g, ' ').trim();
    if (mode === 'text') { if (t && t.length < 70 && t.indexOf(want) >= 0 && (!best || t.length < best.l)) best = { x: x, y: y, l: t.length }; }
    if (mode === 'nav') { t = t.replace(/[0-9]+/g, ' ').split(' ').filter(function (w) { return w && !/^[a-z_]+$/.test(w); }).join(' '); if (t === want && y > innerHeight - 110 && (!best || r.width * r.height > best.l)) best = { x: x, y: y, l: r.width * r.height }; }
    if (mode === 'card') { if (e.hasAttribute('onclick') && y > 110 && y < innerHeight - 120 && r.height >= 44 && r.height <= 170 && r.width > innerWidth * 0.6 && (!best || y < best.y)) best = { x: x, y: y, l: 0 }; }
  });
});
return best;
"""
TEXT_JS = r"""var t = [document.body ? document.body.innerText : '']; (function f(dc) { Array.prototype.forEach.call(dc.querySelectorAll('iframe'), function (x) { try { t.push(x.contentDocument.body.innerText); f(x.contentDocument); } catch (e) {} }); })(document); return t.join('\n');"""
def page_text():
    try: return d.execute_script(TEXT_JS) or ''
    except Exception: return ''
def tap(x, y):
    iw = d.execute_script('return innerWidth'); ih = d.execute_script('return innerHeight')
    d.switch_to.context('NATIVE_APP')
    try:
        r = None
        for _ in range(5):
            try: r = d.find_element(AppiumBy.XPATH, "//*[contains(@class,'WebView')]").rect; break
            except Exception: time.sleep(1.5)
        if r is None:
            w = d.get_window_size(); sb = nb = 0
            try: bars = d.execute_script('mobile: getSystemBars'); sb = bars.get('statusBar', {}).get('height', 0); nb = bars.get('navigationBar', {}).get('height', 0)
            except Exception: pass
            # مقياس واحد من العرض، والمحاذاة من أسفل (الشريط السفلي ثبت صحيحاً بها)؛ الأعلى يتبع بلا انحراف
            sc = w['width'] / float(iw); bottom = w['height'] - nb
            r = {'x': 0, 'y': bottom - ih * sc, 'width': w['width'], 'height': ih * sc}; res['wv_fallback'] = res.get('wv_fallback', 0) + 1
            if res['wv_fallback'] == 1:
                try:
                    src = d.page_source; import re as _re
                    res['wv_classes'] = sorted(set(_re.findall(r'class="([^"]+)"', src)))[:30]; res['wv_bars'] = [sb, nb, w, iw, ih]
                except Exception as e: res['wv_classes'] = repr(e)[:120]
        d.execute_script('mobile: clickGesture', {'x': int(r['x'] + x * r['width'] / float(iw)), 'y': int(r['y'] + y * r['height'] / float(ih))})
    finally: web()
def find(want, mode='text'):
    try: return d.execute_script(FIND_JS, want, mode)
    except Exception as e: log('find err', repr(e)[:100]); return None
def tap_on(want, mode='text', wait=3.0):
    f = find(want, mode)
    if f: tap(f['x'], f['y']); time.sleep(wait)
    return bool(f)
def type_text(s):
    d.switch_to.context('NATIVE_APP')
    try: d.execute_script('mobile: type', {'text': s})
    except Exception:
        try: d.find_element(AppiumBy.CLASS_NAME, 'android.widget.EditText').send_keys(s)
        except Exception as e: log('type err', repr(e)[:100])
    finally: web()

def login(role, tok):
    d.execute_script(tok)
    time.sleep(16); web()

def bottom_tabs():
    js = r"""var o = []; (function f(dc, oy) { var nv = dc.getElementById('nav'); if (nv) Array.prototype.forEach.call(nv.children, function (c) { var t = (c.innerText || '').replace(/[0-9]+/g, '').replace(/\s+/g, ' ').trim(); t = t.split(' ').filter(function (w) { return !/^[a-z_]+$/.test(w); }).join(' '); if (t) o.push(t); });
      Array.prototype.forEach.call(dc.querySelectorAll('iframe'), function (x) { try { f(x.contentDocument); } catch (e) {} }); })(document); return o;"""
    try: return d.execute_script(js) or []
    except Exception: return []

ROLES = [('customer', 'عميل'), ('worker', 'فني'), ('shop', 'محل'), ('area', 'مشرف'), ('owner', 'مالك')]
try:
    check('فتح واجهة التطبيق المضمّنة', web())
    time.sleep(8)
    href = d.execute_script('return location.href'); check('الواجهة من داخل التطبيق (https://localhost)', href.startswith('https://localhost'), href)
    # ===== الزائر قبل الدخول: يجب أن يرى واجهة العميل المعتمدة، لا الصفحة القديمة =====
    for _ in range(12):
        if 'وش اللي خربان' in page_text(): break
        time.sleep(3)
    time.sleep(4); shot('guest_home')
    src = d.execute_script("var f=document.querySelector('iframe');return f?(f.src||''):''") or ''
    gt = page_text()
    check('الزائر يرى واجهة العميل الجديدة (لا القديمة)', 'role=cust' in src and 'وش اللي خربان' in gt, src[-60:])
    log('الزائر: تبويبات', bottom_tabs())
    if tap_on('طلباتي', 'nav', 5):
        shot('guest_orders_tap'); gt2 = page_text()
        check('الزائر: «طلباتي» تطلب الدخول ولا تفتح الطلبات', 'طلباتي ·' not in gt2, gt2[:80].replace('\n', ' '))
    for role, ar in ROLES:
        tok = lab_token(role)
        if not tok: check(f'{ar}: جلسة التجربة', False, 'لا رمز'); continue
        login(role, tok); shot(f'{role}_home')
        t0 = page_text(); check(f'{ar}: دخل التطبيق', len(t0) > 30 and 'سجّل الدخول' not in t0[:200], t0[:100].replace('\n', ' '))
        tabs = bottom_tabs(); log(ar, 'التبويبات', tabs)
        for tb in tabs:
            ok = tap_on(tb, 'nav', 4.5); shot(f'{role}_tab_{tabs.index(tb)}'); log(ar, 'ضغط', tb, ok)
            tt = page_text(); stuck = tt.count('جارٍ التحميل') > 0
            if stuck: time.sleep(6); tt = page_text(); stuck = tt.count('جارٍ التحميل') > 0; shot(f'{role}_tab_{tabs.index(tb)}_wait')
            check(f'{ar}: تبويب «{tb}» يفتح ولا يعلق', ok and not stuck and 'Unexpected token' not in tt, '')
        # الطلبات ← أول طلب ← قروبه
        otab = [x for x in tabs if x in ('الطلبات', 'طلباتي')]
        if otab:
            tap_on(otab[0], 'nav', 5); shot(f'{role}_orders'); ot = page_text()
            if tap_on('', 'card', 7):
                shot(f'{role}_group'); gt = page_text()
                check(f'{ar}: القروب يفتح من الطلبات', len(gt) > 60 and gt[:300] != ot[:300], gt[:80].replace('\n', ' '))
            else: log(ar, 'لا طلبات في القائمة')
        # الرسائل: محادثة ← كتابة وإرسال ← إيموجي ← مشبك
        mtab = [x for x in tabs if 'الرسائل' in x or 'المحادثات' in x]
        if mtab:
            tap_on(mtab[0], 'nav', 5); shot(f'{role}_messages')
            if tap_on('', 'card', 6) and find('#dmTx', 'css'):
                shot(f'{role}_chat')
                msg = f'رسالة تجربة من {ar} داخل التطبيق {int(time.time()) % 1000}'
                f = find('#dmTx', 'css'); tap(f['x'], f['y']); time.sleep(1.5); type_text(msg); time.sleep(1); shot(f'{role}_typed')
                tap_on('#dmSend', 'css', 5); shot(f'{role}_sent')
                check(f'{ar}: الرسالة أُرسلت وظهرت', msg in page_text(), '')
                tap_on('#dmEm', 'css', 2); shot(f'{role}_emoji_panel')
                f = find('👍', 'text'); check(f'{ar}: لوحة الإيموجي تفتح', bool(f), '')
                if f: tap(f['x'], f['y']); time.sleep(1); tap_on('#dmSend', 'css', 5); shot(f'{role}_emoji_sent')
                check(f'{ar}: الإيموجي أُرسل', page_text().count('👍') >= 2, '')
                nimg0 = d.execute_script("var n=0;(function f(dc){n+=dc.querySelectorAll('#dmMs img').length;Array.prototype.forEach.call(dc.querySelectorAll('iframe'),function(x){try{f(x.contentDocument)}catch(e){}})})(document);return n")
                tap_on('#dmClip', 'css', 5); d.switch_to.context('NATIVE_APP'); shot(f'{role}_picker')
                picked = False
                for xp in ["//*[contains(@content-desc,'proof_photo')]", "//*[contains(@text,'proof_photo')]", "//*[contains(@content-desc,'Photo taken')]", "//*[contains(@content-desc,'صورة')]",
                           "//*[@resource-id='com.google.android.providers.media.module:id/icon_thumbnail']", "//*[contains(@resource-id,'thumbnail')]", "//*[contains(@resource-id,'icon_thumb')]"]:
                    try: d.find_element(AppiumBy.XPATH, xp).click(); picked = True; break
                    except Exception: pass
                if not picked:
                    try: open(f'{OUT}/{role}_picker.xml', 'w').write(d.page_source)
                    except Exception: pass
                time.sleep(8); web(); shot(f'{role}_photo_sent')
                nimg1 = d.execute_script("var n=0;(function f(dc){n+=dc.querySelectorAll('#dmMs img').length;Array.prototype.forEach.call(dc.querySelectorAll('iframe'),function(x){try{f(x.contentDocument)}catch(e){}})})(document);return n")
                check(f'{ar}: المشبك أرسل صورة من معرض الجوال', picked and nimg1 > nimg0, f'اختيار={picked} صور {nimg0}→{nimg1}')
                tap_on('#dmBk', 'css', 3)
            else: log(ar, 'لا محادثة مفتوحة')
        # شجرة الفريق: المتصل وغير المتصل (المحل والمشرف والمالك)
        if role in ('shop', 'area', 'owner') and 'فريقي' in tabs:
            tap_on('فريقي', 'nav', 5); tap_on('شجرة فريق', 'text', 6); shot(f'{role}_tree'); tt = page_text()
            check(f'{ar}: شجرة الفريق تُظهر المتصل وغير المتصل', 'متصل' in tt and ('غير متصل' in tt or tt.count('متصل') >= 2), tt[tt.find('شجرة'):][:140].replace('\n', ' '))
        # الإضافة من جهات الاتصال (المحل يدعو فنيين): اختيار جهتين واحدة بعد أخرى ثم «أضِف الكل»
        if role == 'shop' and 'فريقي' in tabs:
            tap_on('فريقي', 'nav', 5); tap_on('الحملة', 'text', 4); shot('shop_campaign')
            picked = []
            for nm in ('Test Tech One', 'Test Tech Two'):
                if not tap_on('اختر من جهات الاتصال', 'text', 5): log('لا زر جهات الاتصال'); break
                d.switch_to.context('NATIVE_APP'); shot(f'shop_contacts_{len(picked)}')
                ok = False
                for xp in [f"//*[@text='{nm}']", f"//*[contains(@text,'{nm}')]", f"//*[contains(@content-desc,'{nm}')]"]:
                    try: d.find_element(AppiumBy.XPATH, xp).click(); ok = True; break
                    except Exception: pass
                if not ok:
                    try: open(f'{OUT}/shop_contacts.xml', 'w').write(d.page_source)
                    except Exception: pass
                time.sleep(4); web(); picked.append(ok)
            shot('shop_contacts_staged'); st = page_text()
            check('محل: اختيار جهتين من جهات الاتصال واحدة بعد أخرى', all(picked) and len(picked) == 2 and ('القائمة (٢)' in st or 'القائمة (2)' in st), f'اختيار={picked}')
            if tap_on('أضِف الكل', 'text', 7):
                shot('shop_contacts_added'); st2 = page_text()
                check('محل: «أضِف الكل» أضاف الجهتين للفريق', 'Test Tech One' in st2 and 'Test Tech Two' in st2 and 'القائمة (٢)' not in st2, st2[:120].replace('\n', ' '))
            else: check('محل: زر «أضِف الكل» ظاهر', False, '')
        # مرشدك (أيقونة أعلى الشاشة)
        before = page_text()
        if tap_on('مرشدك', 'text', 4):
            shot(f'{role}_guide'); gd = page_text()
            check(f'{ar}: «مرشدك» يفتح ويشرح', gd != before and ('مرشدك' in gd) and not ('الدليل للفني والمحل والمشرف' in gd), gd[gd.find('مرشدك'):][:120].replace('\n', ' '))
            tap_on('مرشدك', 'text', 2)
        else: check(f'{ar}: أيقونة «مرشدك» ظاهرة', False, '')
        # الجرس (الإشعارات)
        before = page_text()
        if tap_on('notifications', 'text', 5):
            shot(f'{role}_bell'); bl = page_text()
            check(f'{ar}: الجرس يفتح الإشعارات', bl != before, bl[:120].replace('\n', ' '))
        else:
            d.switch_to.context('NATIVE_APP'); shot(f'{role}_bell_native'); web(); check(f'{ar}: أيقونة الجرس ظاهرة', False, '')
    res['ok'] = all(c['ok'] for c in res['checks'])
except Exception as e:
    res['error'] = repr(e)[:400]; res['ok'] = False; log('استثناء', repr(e)[:300])
finally:
    try: d.quit()
    except Exception: pass
    json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
