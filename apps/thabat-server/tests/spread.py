#!/usr/bin/env python3
"""الأجهزة العريضة: على آيباد وقابل الطي تظهر صفحتا المصحف متقابلتين (فردية يميناً)، وعلى الجوال صفحة واحدة، وبلا تمرير أفقي."""
import json, os, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'invite'); os.makedirs(OUT, exist_ok=True)
FAILS = []
def check(n, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + n, '' if ok else info)
    if not ok: FAILS.append(n)
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); B = f'http://127.0.0.1:{port}'
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(port), 'DATA_DIR': tempfile.mkdtemp(), 'ORIGIN': B, 'TEST_AUTH': '1', 'WEB_OPEN': '1'})
for _ in range(50):
    try: urllib.request.urlopen(B + '/healthz'); break
    except Exception: time.sleep(.2)
def api(path, body=None, sess=None, method=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)))
try:
    dad = api('/api/auth/test', {'ident': 'd'})['session']; api('/api/v2/family', {'name': 'ع'}, dad)
    k = api('/api/v2/kids', {'name': 'أم', 'age': 40, 'kind': 'adult', 'readPages': 2, 'start': 114}, dad)
    kid = api('/api/auth/test', {'ident': 'k'})['session']; api('/api/v2/invites/' + k['invite']['url'].split('/i/')[1] + '/claim', {}, kid)
    st = api(f'/api/v2/kids/{k["id"]}/state', None, kid); check('خطة التلاوة مفعّلة وصفحتها من البيانات', st['reading']['target'] == 2 and st['readPage'] == 562, st.get('reading'))
    api(f'/api/v2/kids/{k["id"]}/read', {'page': 562}, kid)   # 562 يقابلها 561 غير متوفرة في البيانات؛ نبدأ من 563 (يقابلها 564)
    check('الصفحة التالية 563', api(f'/api/v2/kids/{k["id"]}/state', None, kid)['readPage'] == 563)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, w, h, spread in (('آيباد أفقي', 1024, 768, True), ('آيباد عمودي', 768, 1024, True), ('قابل للطي مفتوح', 720, 840, True), ('جوال', 390, 844, False)):
            ctx = b.new_context(viewport={'width': w, 'height': h}); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{kid}')}}catch(e){{}}")
            pg = ctx.new_page(); pg.goto(B + f'/lesson/{k["id"]}?kind=tilawa'); pg.wait_for_selector('.mpage', timeout=20000); pg.wait_for_timeout(800)
            n = pg.locator('.mpage').count(); check(f'{name}: عدد الصفحات المعروضة', n == (2 if spread else 1), n)
            if spread:
                xs = pg.eval_on_selector_all('.mpage', "els=>els.map(e=>e.getBoundingClientRect().left)")
                nums = pg.eval_on_selector_all('.mpage .mnum span', "els=>els.map(e=>+e.textContent)")
                check(f'{name}: الصفحة الفردية يميناً والزوجية يساراً', len(nums) == 2 and ((nums[0] % 2 == 1) == (xs[0] > xs[1])), (nums, xs))
            sw = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); check(f'{name}: بلا تمرير أفقي', sw <= 1, sw)
            pg.screenshot(path=OUT + f'/spread_{w}x{h}.png'); ctx.close()
        b.close()
finally:
    srv.terminate()
sys.exit(1 if FAILS else 0)
