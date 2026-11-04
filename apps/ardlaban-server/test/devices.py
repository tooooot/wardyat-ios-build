#!/usr/bin/env python3
"""اختبار أجهزة عروض لبن (يعمل على GitHub لا على السيرفر): خادم حقيقي على قاعدة مؤقتة ببيانات تجريبية،
ثم لكل جهاز (آيفون/آيباد = WebKit، أندرويد = Chromium) يصوّر كل الشاشات وشاشات الدخول (ويب + تطبيق iOS/أندرويد محاكى + اختيار الصفة)
ويفحص آلياً: تمرير أفقي، أهداف لمس صغيرة، خطوط صغيرة، نصوص مقصوصة، صور بلا alt، أخطاء JS/شبكة، زمن التحميل.
المخرجات: out/devices/*.png و out/devices/report.json و out/devices/report.md"""
import json, os, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'devices'); os.makedirs(OUT, exist_ok=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close(); B = f'http://127.0.0.1:{PORT}'; D = tempfile.mkdtemp(); ADMIN = 'A' * 32
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': D, 'ADMIN_TOKEN': ADMIN, 'BASE_URL': B, 'CORE_API_KEY': '', 'TEST_NO_LIMIT': '1', 'REVIEWER_EMAIL': 'reviewer@wardyat.net', 'REVIEWER_SALT': 'devsalt', 'REVIEWER_HASH': __import__('hashlib').scrypt(b'Dev-Review-1', salt=b'devsalt', n=16384, r=8, p=1, dklen=32).hex()}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(B + '/healthz'); break
    except Exception: time.sleep(.25)

# ---- بيانات تجريبية (لا صلة لها ببيانات الإنتاج) ----
db = sqlite3.connect(os.path.join(D, 'ardlaban.db')); t = int(time.time() * 1000)
SHOPS = [('مطعم الرياض للمشويات', 'rest', 24.5805, 46.7210, 'مشاوي'), ('كافيه حي لبن', 'cafe', 24.5830, 46.7180, 'قهوة'), ('بقالة النخبة', 'market', 24.5790, 46.7240, 'مقاضي'),
         ('خضار وفواكه الأمانة', 'veg', 24.5815, 46.7200, 'خضار'), ('مغسلة اللمعة', 'laundry', 24.5800, 46.7230, 'غسيل'), ('حلويات السعد', 'cafe', 24.5822, 46.7195, 'حلى'),
         ('برجر ستيشن', 'rest', 24.5840, 46.7170, 'برجر'), ('صيدلية الشفاء', 'pharm', 24.5795, 46.7215, 'صيدلية')]
OFFERS = ['خصم 25% على وجبات الغداء من 12 إلى 4', 'قهوة مجانية مع أي حلى', 'خصم 15% على مشترياتك فوق 100 ريال', 'كيلو الطماطم بريال واحد فقط', 'اغسل 5 ثياب والسادس مجاني', 'اشترِ كيكة وخذ الثانية بنصف السعر', 'وجبة برجر مع بطاطس ومشروب بـ 19 ريال', 'خصم 10% على الفيتامينات']
TOK = {}
for i, (n, c, la, ln, _) in enumerate(SHOPS, 1):
    tok = f'S{i:02d}' + 'x' * 21; TOK[i] = tok
    db.execute("INSERT INTO shops(id,name,cat,phone,lat,lng,token,claimed,created,updated) VALUES(?,?,?,?,?,?,?,1,?,?)", (i, n, c, '966500000000', la, ln, tok, t, t))
    db.execute("INSERT INTO offers(shop_id,title,detail,ends_at,created) VALUES(?,?,?,?,?)", (i, OFFERS[i - 1], '', t + (i * 5 + 3) * 3600e3, t - i * 600e3))
db.execute("UPDATE shops SET preorder=1, order_phone='966500000000' WHERE id IN (1,2,7)"); db.execute("INSERT INTO shops(id,name,cat,token,claimed,created,updated) VALUES(9,'محل لم ينضم','other',?,0,?,?)", ('S09' + 'x' * 21, t, t))
db.commit(); db.close()

def post(path, body):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})))
    except Exception as e: return {'err': str(e)}
order = post('/api/order', {'offer_id': 1, 'name': 'عميل تجريبي', 'min': 30, 'note': 'بدون بصل', 'vid': 'dev-test-vid-0001'})
ORDER_URL = ''
try: ORDER_URL = (order.get('confirm_url') or order.get('url') or '').replace('https://ardlaban.wardyat.net', '')
except Exception: pass
if not ORDER_URL:
    d2 = sqlite3.connect(os.path.join(D, 'ardlaban.db')); r = d2.execute("SELECT token FROM orders ORDER BY id DESC LIMIT 1").fetchone(); d2.close(); ORDER_URL = f'/o/{r[0]}' if r else ''

# ---- أدوار الدخول المحاكاة (واجهة فقط؛ التحقق الحقيقي من جوجل/آبل يمرّ بـwardyat-core ولا يُختبر هنا) ----
ROLES = {
    'customer': {'ok': True, 'email': 'user@example.com', 'name': '', 'role': 'عميل', 'link': None, 'roles': [{'kind': 'customer', 'label': 'عميل', 'name': '', 'link': B + '/'}]},
    'multi': {'ok': True, 'email': 'owner@example.com', 'name': 'كافيه حي لبن', 'role': 'محل', 'link': B + '/s/' + TOK[2], 'roles': [{'kind': 'shop', 'label': 'محل: كافيه حي لبن', 'name': 'كافيه حي لبن', 'link': B + '/s/' + TOK[2]}, {'kind': 'staff', 'label': 'فريق: دعم', 'name': 'x', 'link': B + '/a/' + ADMIN}, {'kind': 'customer', 'label': 'عميل', 'name': '', 'link': B + '/'}]},
}
CUSTOM = {'Galaxy S24': None}
LIST = ['iPhone SE', 'iPhone 15 Pro Max', 'iPad Mini', 'iPad Pro 11', 'iPad Pro 11 landscape', 'Galaxy S9+', 'Galaxy S24', 'Pixel 7', 'Galaxy Tab S9']

AUDIT = """() => {
  const vw = document.documentElement.clientWidth, out = {hscroll: document.documentElement.scrollWidth - vw, small_tap: [], small_font: 0, clipped: [], no_alt: 0, offscreen: []};
  const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'; };
  document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[onclick]').forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect(); if (Math.min(r.width, r.height) < 44 && !(e.tagName === 'A' && e.closest('p,li') && getComputedStyle(e).display === 'inline')) out.small_tap.push((e.innerText || e.getAttribute('aria-label') || e.placeholder || e.tagName).trim().slice(0, 24) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
  out.small_tap = out.small_tap.slice(0, 8);
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { if (n.textContent.trim().length > 1 && n.parentElement && vis(n.parentElement) && parseFloat(getComputedStyle(n.parentElement).fontSize) < 12) out.small_font++; }
  document.querySelectorAll('h1,h2,h3,b,span,button,a,div').forEach(e => { if (!vis(e) || e.children.length) return; const cs = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && e.innerText.trim()) out.clipped.push(e.innerText.trim().slice(0, 30)); });
  out.clipped = out.clipped.slice(0, 5);
  document.querySelectorAll('img').forEach(i => { if (vis(i) && !i.hasAttribute('alt')) out.no_alt++; });
  document.querySelectorAll('body *').forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect(); if ((r.right > vw + 3 || r.left < -3) && !e.closest('[style*="overflow"]') && getComputedStyle(e).position !== 'fixed' && out.offscreen.length < 4 && e.children.length === 0) out.offscreen.push((e.tagName + ':' + (e.innerText || '').trim().slice(0, 16)) + ' ' + Math.round(r.left) + '→' + Math.round(r.right)); });
  out.vp = vw + 'x' + innerHeight; return out; }"""
NATIVE = "window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'%s',Plugins:{SocialLogin:{initialize:async()=>({}),login:async()=>{throw new Error('user cancelled')}}},registerPlugin:()=>({})};"

REP = []
def run_device(p, name):
    spec = p.devices.get(name)
    if not spec: return
    eng = spec.get('default_browser_type', 'chromium'); br = getattr(p, eng).launch()
    tag = name.replace(' ', '_').replace('(', '').replace(')', ''); plat = 'ios' if ('iPhone' in name or 'iPad' in name) else 'android'
    errs = []
    def shot(ctx_page, key, label, audit=True, full=True):
        r = {'device': name, 'screen': label}
        try:
            ctx_page.wait_for_timeout(700)
            if audit: r['audit'] = ctx_page.evaluate(AUDIT)
            ctx_page.screenshot(path=f'{OUT}/{tag}__{key}.png', full_page=full)
        except Exception as e: r['error'] = str(e).splitlines()[0][:140]
        REP.append(r); return r
    def newctx(native=None, vid='dev-test-vid-0001'):
        opts = {k: v for k, v in spec.items() if k != 'default_browser_type'}; opts['locale'] = 'ar-SA'
        c = br.new_context(**opts)
        if native: c.add_init_script(NATIVE % native)
        c.add_init_script(f"try{{localStorage.setItem('al_vid','{vid}')}}catch(e){{}}")
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append((name, pg.url.replace(B, ''), str(e)[:140])))
        pg.on('response', lambda r: errs.append((name, pg.url.replace(B, ''), f'HTTP {r.status} {r.url.replace(B, "")[:60]}')) if r.status >= 400 and r.url.startswith(B) else None)
        return c, pg
    def go(pg, path):
        t0 = time.time(); pg.goto(B + path, wait_until='load', timeout=45000); return round(time.time() - t0, 2)
    try:
        # --- العميل ---
        c, pg = newctx()
        for key, label, path in [('01_home', 'العميل: الرئيسية (العروض)', '/'), ('02_shops', 'العميل: تبويب المحلات', '/?t=shops'), ('03_map', 'العميل: الخريطة', '/?t=map'), ('04_profile', 'العميل: صفحة محل', '/?p=2'), ('05_door', 'العميل: باركود الباب', '/?src=door&s=2')]:
            ms = go(pg, path); r = shot(pg, key, label); r['load_s'] = ms
        go(pg, '/')
        try:
            pg.locator('.ocard').first.click(timeout=6000); r = shot(pg, '06_offer_modal', 'العميل: نافذة العرض', full=False)
        except Exception as e: REP.append({'device': name, 'screen': 'العميل: نافذة العرض', 'error': 'تعذّر فتح البطاقة: ' + str(e).splitlines()[0][:80]})
        c.close()
        # --- لقطات المتجرين (إطار الشاشة فقط، بلا تمرير) ---
        if name in ('iPhone 15 Pro Max', 'Galaxy S24'):
            sname = 'ios' if name.startswith('iPhone') else 'android'
            if sname == 'ios':
                c2 = br.new_context(viewport={'width': 430, 'height': 932}, device_scale_factor=3, is_mobile=True, has_touch=True, locale='ar-SA', user_agent=spec.get('user_agent')); pg2 = c2.new_page()
            else:
                c2 = br.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3, is_mobile=True, has_touch=True, locale='ar-SA', user_agent=spec.get('user_agent')); pg2 = c2.new_page()
            def st(i, path, pre=None):
                try:
                    pg2.goto(B + path, wait_until='load', timeout=45000); pg2.wait_for_timeout(2500)
                    if pre: pre()
                    pg2.screenshot(path=os.path.join(OUT, f'STORE_{sname}_{i}.png'))
                except Exception as e: REP.append({'device': name, 'screen': f'لقطة المتجر {i}', 'error': str(e).splitlines()[0][:100]})
            st(1, '/')
            st(2, '/', lambda: (pg2.locator('.ocard').first.click(timeout=6000), pg2.wait_for_timeout(1200)))
            st(3, '/?t=shops'); st(4, '/', lambda: (pg2.locator('.ocard').first.click(timeout=6000), pg2.wait_for_timeout(900), pg2.get_by_text('اطلب مسبقاً').first.click(timeout=4000), pg2.wait_for_timeout(1000))); st(5, '/?t=map')
            c2.close()
        # --- الدخول ---
        c, pg = newctx(); go(pg, '/login.html'); shot(pg, '10_login_web', 'الدخول: ويب (زر Google فقط)')
        go(pg, '/login.html#review'); shot(pg, '11_login_review', 'الدخول: نموذج المراجعة المخفي'); c.close()
        for pl in ('ios', 'android'):
            if pl != plat: continue
            c, pg = newctx(native=pl); go(pg, '/login.html'); shot(pg, f'12_login_native_{pl}', f'الدخول: تطبيق {pl} (محاكى)')
            try: pg.locator('#apple, #gbtn button').first.click(timeout=3000); pg.wait_for_timeout(600); shot(pg, f'13_login_cancel_{pl}', f'الدخول: بعد إلغاء {pl}', full=False)
            except Exception: pass
            c.close()
        # --- البروفايل والترقية: زائر ← دخول ← عميل ← سجّل كمحل ---
        import sqlite3
        SESS = 'Q' * 30
        try:
            cn = sqlite3.connect(os.path.join(D, 'ardlaban.db')); cn.execute('INSERT OR REPLACE INTO sessions(token,email,created) VALUES(?,?,?)', (SESS, f'cust_{tag}@example.com', int(time.time() * 1000))); cn.commit(); cn.close()
        except Exception as e: REP.append({'device': name, 'screen': 'جلسة الاختبار', 'error': str(e)[:100]})
        c, pg = newctx(native=plat if False else None); go(pg, '/')
        try:
            pg.locator('button[title="حسابي"]').click(timeout=4000); pg.wait_for_timeout(1200)
            if '/login.html' not in pg.url: REP.append({'device': name, 'screen': 'الزائر', 'error': 'الضغط على البروفايل لم يفتح الدخول: ' + pg.url})
            else: shot(pg, '14_profile_guest', 'الزائر: أيقونة البروفايل تفتح صفحة الدخول فقط')
        except Exception as e: REP.append({'device': name, 'screen': 'أيقونة البروفايل', 'error': str(e).splitlines()[0][:100]})
        c.close()
        c, pg = newctx(); acct = json.dumps({'sess': SESS, 'email': f'cust_{tag}@example.com', 'name': 'عميل', 'role': 'عميل', 'roles': [{'kind': 'customer', 'label': 'عميل', 'name': '', 'path': '/'}]})
        pg.add_init_script("try{localStorage.setItem('al_acct'," + json.dumps(acct) + ")}catch(e){}")
        go(pg, '/')
        try:
            pg.locator('button[title="حسابي"]').click(timeout=4000); pg.wait_for_timeout(900); shot(pg, '15_profile_customer', 'العميل: البروفايل (سجّل كمحل)', full=False)
            pg.get_by_text('سجّل كمحل').click(timeout=3000); pg.wait_for_timeout(1500); shot(pg, '16_register_shop', 'العميل: نموذج سجّل كمحل')
            pg.fill('input[placeholder="اسم المحل"]', 'مخبز الاختبار'); pg.select_option('select', 'rest'); pg.fill('input[type=tel]', '0551234567')
            pg.locator('#map').click(position={'x': 120, 'y': 120}); pg.wait_for_timeout(500); shot(pg, '17_register_filled', 'العميل: النموذج معبّأ والدبوس موضوع')
            pg.get_by_text('أرسل الطلب').click(); pg.wait_for_timeout(1500); shot(pg, '18_register_pending', 'العميل: الطلب قيد المراجعة')
            if 'قيد المراجعة' not in pg.inner_text('body'): REP.append({'device': name, 'screen': 'الترقية', 'error': 'لم تظهر حالة قيد المراجعة'})
        except Exception as e: REP.append({'device': name, 'screen': 'سجّل كمحل', 'error': str(e).splitlines()[0][:140]})
        c.close()
        # --- المراجعون: دخول ثم لوحة المحل ثم حذف الحساب ---
        def dbq(sql, args=()):
            cn = sqlite3.connect(os.path.join(D, 'ardlaban.db')); r = cn.execute(sql, args).fetchone(); cn.close(); return r[0] if r else None
        c, pg = newctx()
        try:
            go(pg, '/login.html#review'); pg.fill('#rem', 'reviewer@wardyat.net'); pg.fill('#rpw', 'Dev-Review-1'); shot(pg, '40_reviewer_form', 'المراجع: نموذج الدخول معبّأ', full=False)
            pg.click('#rgo'); pg.wait_for_url('**/s/**', timeout=10000); pg.wait_for_timeout(1500); shot(pg, '41_reviewer_panel', 'المراجع: لوحة المحل بعد الدخول', full=False)
            if 'مراجع' not in pg.evaluate("localStorage.getItem('al_acct')||''"): REP.append({'device': name, 'screen': 'المراجع', 'error': 'لم تُحفظ الجلسة'})
            go(pg, '/'); pg.locator('button[title="حسابي"]').click(timeout=4000); pg.wait_for_timeout(1200); shot(pg, '42_reviewer_profile', 'المراجع: البروفايل (لوحة المحل + حذف الحساب)', full=False)
            if 'محل: مراجع' not in pg.inner_text('body'): REP.append({'device': name, 'screen': 'المراجع', 'error': 'لا يظهر دور محل المراجع في البروفايل'})
            pg.get_by_text('حذف حسابي').first.click(timeout=3000); pg.wait_for_timeout(500); shot(pg, '43_delete_confirm', 'المراجع: تأكيد حذف الحساب', full=False)
            pg.get_by_text('نعم، احذف حسابي').click(timeout=3000); pg.wait_for_timeout(1500)
            left = pg.evaluate("localStorage.getItem('al_acct')")
            n = dbq("select count(*) from accounts where email='reviewer@wardyat.net'"); ns = dbq("select count(*) from sessions where email='reviewer@wardyat.net'")
            if left or n or ns: REP.append({'device': name, 'screen': 'حذف حساب المراجع', 'error': f'لم يُحذف: local={bool(left)} accounts={n} sessions={ns}'})
            shot(pg, '44_after_delete', 'المراجع: بعد الحذف (عودة لحالة الزائر)', full=False)
        except Exception as e: REP.append({'device': name, 'screen': 'دورة المراجع', 'error': str(e).splitlines()[0][:140]})
        c.close()
        # عميل عادي: حذف من البروفايل ومن صفحة الحذف
        for mode in ('profile', 'page'):
            em = f'del_{mode}_{tag}@example.com'; sess = ('D' if mode == 'profile' else 'E') * 30
            try:
                cn = sqlite3.connect(os.path.join(D, 'ardlaban.db')); t_ = int(time.time() * 1000)
                cn.execute('INSERT OR REPLACE INTO sessions(token,email,created) VALUES(?,?,?)', (sess, em, t_)); cn.execute('INSERT OR REPLACE INTO accounts(email,provider,created,last) VALUES(?,?,?,?)', (em, 'google', t_, t_)); cn.execute('INSERT OR REPLACE INTO follows(vid,shop_id,ts) VALUES(?,?,?)', ('acct:' + em, 1, t_)); cn.commit(); cn.close()
                c, pg = newctx(); pg.add_init_script("try{localStorage.setItem('al_acct'," + json.dumps(json.dumps({'sess': sess, 'email': em, 'name': 'عميل', 'role': 'عميل', 'roles': [{'kind': 'customer', 'label': 'عميل', 'name': '', 'path': '/'}]})) + ")}catch(e){}")
                if mode == 'profile':
                    go(pg, '/'); pg.locator('button[title="حسابي"]').click(timeout=4000); pg.wait_for_timeout(900); pg.get_by_text('حذف حسابي').first.click(timeout=3000); pg.get_by_text('نعم، احذف حسابي').click(timeout=3000)
                else:
                    go(pg, '/delete.html'); shot(pg, '45_delete_page', 'صفحة الحذف (مسجَّل الدخول)', full=True)
                    pg.get_by_text('احذف حسابي').first.click(timeout=3000); pg.get_by_text('نعم، احذف نهائياً').click(timeout=3000)
                pg.wait_for_timeout(1500)
                n = dbq('select count(*) from accounts where email=?', (em,)); ns = dbq('select count(*) from sessions where email=?', (em,)); nf = dbq('select count(*) from follows where vid=?', ('acct:' + em,))
                if n or ns or nf or pg.evaluate("localStorage.getItem('al_acct')"): REP.append({'device': name, 'screen': 'حذف عميل: ' + mode, 'error': f'accounts={n} sessions={ns} follows={nf}'})
                if mode == 'page': shot(pg, '46_delete_page_done', 'صفحة الحذف: بعد الحذف', full=False)
                c.close()
            except Exception as e: REP.append({'device': name, 'screen': 'حذف عميل: ' + mode, 'error': str(e).splitlines()[0][:140]})
        for key, lab in (('multi', 'عدة صفات: ادخل بصفتك'),):
            c, pg = newctx(native=plat); go(pg, '/login.html')
            pg.evaluate("([j,k])=>{var st=(j.roles||[]).filter(function(x){return x.kind!=='customer'}),cu={kind:'customer',label:'عميل',link:'/'};chooser(j,k==='multi'?st:[],cu)}", [ROLES[key], key]); pg.wait_for_timeout(500); shot(pg, f'14_chooser_{key}', f'الدخول: {lab}')
            if key == 'customer':
                try: pg.get_by_text('أنا صاحب محل').click(timeout=3000); pg.wait_for_timeout(900); shot(pg, '15_pick_shop', 'الدخول: اختيار المحل')
                except Exception as e: REP.append({'device': name, 'screen': 'الدخول: اختيار المحل', 'error': str(e).splitlines()[0][:100]})
            c.close()
        # --- المحل والإدارة والصفحات القانونية ---
        c, pg = newctx()
        for key, label, path in [('20_shop', 'المحل: لوحة المحل', f'/s/{TOK[2]}'), ('21_shop_bad', 'المحل: رابط خاطئ', '/s/' + 'z' * 24), ('22_admin', 'المسوّق: لوحة الإدارة', f'/a/{ADMIN}'), ('23_order', 'المحل: تأكيد الطلب', ORDER_URL or '/o/none'), ('24_support', 'الدعم', '/support.html'), ('25_privacy', 'الخصوصية', '/privacy.html'), ('26_delete', 'حذف البيانات', '/delete.html')]:
            ms = go(pg, path); r = shot(pg, key, label); r['load_s'] = ms
        # تبويبات الإدارة
        go(pg, f'/a/{ADMIN}')
        for i, tab in enumerate(['الدفعة', 'المحلات', 'المزيد']):
            try: pg.locator('nav button, #nav button, .nav button, footer button').filter(has_text=tab).first.click(timeout=2500); shot(pg, f'27_admin_{i}', f'المسوّق: تبويب {tab}')
            except Exception: pass
        try:
            go(pg, f'/a/{ADMIN}'); shot(pg, '28_admin_tasks', 'المسوّق: المهمة الآن (إرسال الصفحة + الفيديو)', full=False)
            pg.evaluate("tab='shops';render()"); pg.wait_for_timeout(600); shot(pg, '28b_admin_shops', 'المدير: المحلات = رحلة كل محل', full=False); pg.evaluate("introSheet(D.shops[0])"); pg.wait_for_timeout(1200); shot(pg, '29_admin_video', 'المسوّق: الرسالة ١ (تعريف + نزّل الفيديو)', full=False)
        except Exception as e: REP.append({'device': name, 'screen': 'مسار المحل', 'error': str(e).splitlines()[0][:120]})
        try:
            go(pg, f'/a/{ADMIN}'); pg.locator('nav button, #nav button, .nav button, footer button').filter(has_text='المزيد').first.click(timeout=2500); pg.wait_for_timeout(400)
            pg.get_by_text('الأدوار والصلاحيات').first.click(timeout=3000); pg.wait_for_timeout(1200); shot(pg, '30_admin_team', 'المدير: الفريق (اختر من المسجّلين + ادعُ)')
            pg.get_by_text('التالي: اختر الدور').first.scroll_into_view_if_needed(); pg.fill('input[placeholder="اسم الشخص"]', 'سالم'); pg.get_by_text('التالي: اختر الدور').click(); pg.wait_for_timeout(500); shot(pg, '31_admin_pick_role', 'المدير: اختيار الدور', full=False)
            pg.get_by_text('مسوّق').first.click(); pg.wait_for_timeout(1000); shot(pg, '32_admin_invite_sent', 'المدير: الدعوة جاهزة للواتساب', full=False)
            if 'أرسل الدعوة بواتساب' not in pg.inner_text('body'): REP.append({'device': name, 'screen': 'الدعوة', 'error': 'لا يظهر زر الواتساب'})
        except Exception as e: REP.append({'device': name, 'screen': 'الفريق', 'error': str(e).splitlines()[0][:140]})
        c.close()
    except Exception as e: REP.append({'device': name, 'screen': 'عام', 'error': str(e).splitlines()[0][:160]})
    finally: br.close()
    return errs

ALL_ERR = []
want = [a for a in sys.argv[1:] if a] or LIST
with sync_playwright() as p:
    for n in want:
        print('>>', n, flush=True)
        e = run_device(p, n); ALL_ERR += e or []
srv.kill()
json.dump({'rows': REP, 'errors': ALL_ERR}, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
# ملخص مقروء
L = ['# تقرير أجهزة عروض لبن', '']
for r in REP:
    a = r.get('audit') or {}; flags = []
    if a.get('hscroll', 0) > 1: flags.append(f"تمرير أفقي {a['hscroll']}px")
    if a.get('small_tap'): flags.append(f"{len(a['small_tap'])} أهداف لمس <44px: " + ' | '.join(a['small_tap'][:4]))
    if a.get('small_font'): flags.append(f"{a['small_font']} نص <12px")
    if a.get('clipped'): flags.append('مقصوص: ' + ' | '.join(a['clipped'][:3]))
    if a.get('no_alt'): flags.append(f"{a['no_alt']} صور بلا alt")
    if a.get('offscreen'): flags.append('خارج الشاشة: ' + ' | '.join(a['offscreen'][:3]))
    if r.get('load_s', 0) > 4: flags.append(f"تحميل {r['load_s']}ث")
    if r.get('error'): flags.append('خطأ: ' + r['error'])
    L.append(f"- {r['device']} · {r['screen']} · {'; '.join(flags) or 'نظيف'}")
L += ['', '## أخطاء JS/شبكة'] + [f'- {d} {u} {m}' for d, u, m in ALL_ERR]
open(f'{OUT}/report.md', 'w').write('\n'.join(L)); print('\n'.join(L))
