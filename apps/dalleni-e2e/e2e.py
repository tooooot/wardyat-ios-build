#!/usr/bin/env python3
# اختبارات معلم من الطرف للطرف: نسخة معزولة ببيانات وهمية، حسابات لكل دور، ضغط حقيقي في الواجهة، تحقق، وصورة إثبات.
# يعمل على GitHub (dalleni-e2e.yml). لا يلمس بيانات الإنتاج ولا يرسل شيئاً لأحد.
import time, hashlib, json, os, re, subprocess, sys, time, traceback, urllib.request
from playwright.sync_api import sync_playwright

SERVER = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2])
H = 'http://127.0.0.1:8080'; KEY = 'e2e-key'; PREV = 'e2e-prev'
os.makedirs(OUT, exist_ok=True)
DB = os.path.join(OUT, '..', 'e2e-db'); os.makedirs(DB, exist_ok=True)
NOW = int(time.time() * 1000)


def user(i, name, **kw):
    return dict({'id': i, 'name': name, 'role': 'customer', 'createdAt': NOW - 5 * 864 * 10**5}, **kw)


def mail(i, name, em):
    return user(i, name, email=em, emailVerified=True)


def staff(name, role, em, **kw):
    return dict({'name': name, 'role': role, 'email': em, 'at': NOW}, **kw)


def worker(i, name, phone, **kw):
    return dict({'id': i, 'name': name, 'phone': phone, 'craft': 'ac', 'claimed': True, 'verified': True, 'jobs': 0, 'rating': 0, 'ratingCount': 0,
                 'lat': 21.541, 'lng': 39.171, 'slug': i, 'createdAt': NOW - 864 * 10**5}, **kw)


seed = {
    'users': {
        'uo': mail('uo', 'المالك', 'owner@e2e.test'), 'usup': mail('usup', 'سعد المشرف', 'sup@e2e.test'),
        'ufin': mail('ufin', 'فهد المالية', 'fin@e2e.test'), 'umkt': mail('umkt', 'مها المسوقة', 'mkt@e2e.test'),
        'ushop': user('ushop', 'صاحب محل البرد', phone='966500000001'), 'uest': user('uest', 'صاحب مؤسسة', phone='966500000002'),
        'uw': user('uw', 'سالم الفني', phone='966500000003', role='worker'),
    },
    'sessions': {'towner': 'uo', 'tsup': 'usup', 'tfin': 'ufin', 'tmkt': 'umkt', 'tshop': 'ushop', 'test': 'uest', 'tw': 'uw'},
    'districts': {'d1': {'id': 'd1', 'name': 'الصفا', 'lat': 21.545, 'lng': 39.172}, 'd2': {'id': 'd2', 'name': 'السلامة', 'lat': 21.60, 'lng': 39.15}},
    'staff': {'a' * 64: staff('سعد المشرف', 'area', 'sup@e2e.test', districts=['d1'], phone='966500000021'),
              'b' * 64: staff('بدر المشرف', 'area', 'sup2@e2e.test', districts=['d2'], phone='966500000022'),
              'c' * 64: staff('فهد المالية', 'finance', 'fin@e2e.test'), 'e' * 64: staff('مها المسوقة', 'marketer', 'mkt@e2e.test')},
    'workers': {
        'w1': worker('w1', 'سالم الفني', '966500000003', userId='uw', partnerId='p1', estId='e1', jobs=3, rating=4.7, ratingCount=3),
        'w2': worker('w2', 'ماجد المنتظر', '966500000004', verified=False, partnerId='p1', autoPlaced='suggested', source='join'),
    },
    'shops': {'s1': {'id': 's1', 'name': 'محل البرد', 'phone': '966500000001', 'lat': 21.54, 'lng': 39.17, 'crafts': ['ac'], 'craft': 'ac', 'status': 'registered', 'source': 'signup'}},
    'partners': {'p1': {'id': 'p1', 'userId': 'ushop', 'name': 'محل البرد', 'phone': '966500000001', 'type': 'shop', 'status': 'active', 'shopId': 's1', 'token': 'a' * 32, 'code': 'AAA111', 'maxUnrated': 15, 'consent': True, 'createdAt': NOW}},
    'establishments': {'e1': {'id': 'e1', 'name': 'مؤسسة النخبة', 'phone': '966500000002', 'userId': 'uest', 'token': 'b' * 32, 'confirmedAt': NOW, 'createdAt': NOW}},
    'commissions': [{'id': 'c1', 'workerId': 'w1', 'requestId': 'r0', 'amount': 5, 'status': 'due', 'at': NOW - 864 * 10**5}],
    'requests': {}, 'referrals': {}, 'otps': {}, 'outbox': [], 'seq': 0, 'ledger': [], 'invites': {}, 'audit': [],
}
json.dump(seed, open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)

env = dict(os.environ, DB_FILE=os.path.join(DB, 'db.json'), ADMIN_KEY=KEY, APP_PREVIEW_KEY=PREV, AUTH_SECRET='e2e-secret', BASE_URL=H, PORT='8080',
           ADMIN_EMAILS='owner@e2e.test', DEV_OTP='1', REQUIRE_SHOP='1', EXPANSION='0')
srv = subprocess.Popen(['node', 'server.js'], cwd=SERVER, env=env, stdout=open(os.path.join(OUT, '..', 'server.log'), 'w'), stderr=subprocess.STDOUT)


def api(method, path, body=None, token=None, admin=False):
    h = {'content-type': 'application/json'}
    if token:
        h['authorization'] = 'Bearer ' + token
    if admin:
        h['x-admin-key'] = KEY
    r = urllib.request.Request(H + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'{}')
        except Exception:
            return e.code, {}


for _ in range(60):
    try:
        if api('GET', '/healthz')[0] == 200:
            break
    except Exception:
        time.sleep(0.5)

JS = """() => { const out=[]; const root=document.querySelector("flt-semantics"); const off=root?root.getBoundingClientRect().x:0; for (const n of document.querySelectorAll('flt-semantics')) {
  let t = n.getAttribute('aria-label') || '';
  if (!t) { for (const c of n.childNodes) { if (c.nodeName !== 'FLT-SEMANTICS' && c.nodeName !== 'FLT-SEMANTICS-CONTAINER') t += ' ' + (c.textContent || ''); } }
  t = t.replace(/[\\u200e\\u200f\\u2066-\\u2069\\u202a-\\u202e]/g,'').replace(/\\s+/g,' ').trim();
  if (!t) continue; const r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
  out.push({t, x:r.x - off + r.width/2, y:r.y + r.height/2, a:r.width*r.height, b: n.getAttribute('role') === 'button' || n.hasAttribute('flt-tappable')}); } return out; }"""


class Fail(Exception):
    pass


class T:
    def __init__(self, browser, tid):
        self.b, self.id, self.shots, self.ctx, self.pg = browser, tid, [], None, None

    def open(self, token, app=False):
        self.close()
        self.ctx = self.b.new_context(viewport={'width': 390, 'height': 844}, locale='ar-SA', geolocation={'latitude': 21.54, 'longitude': 39.17}, permissions=['geolocation'])
        self.ctx.route(re.compile(r'https?://[^/]*wardyat\.net/.*'), lambda r: r.abort())
        self.ctx.add_cookies([{'name': 'dl_preview', 'value': hashlib.sha256(('preview:' + PREV).encode()).hexdigest()[:24], 'url': H}])
        self.pg = self.ctx.new_page()
        if app:   # غلاف التطبيق: تظهر خطوات الإرسال؛ واتساب لا يُفتح فعلاً
            self.pg.add_init_script('window.Capacitor={};')
        self.pg.add_init_script("localStorage.setItem('flutter.token', JSON.stringify(%s));for(const k of ['intro_seen','tour_shop','tour_staff','tour_worker','tour_customer'])localStorage.setItem('flutter.'+k,'true');" % json.dumps(token))
        self.pg.goto(H + '/', wait_until='load', timeout=90000)
        self.pg.wait_for_selector('flt-semantics-placeholder', state='attached', timeout=90000)
        self.wait(5000)
        self.pg.evaluate("document.querySelector('flt-semantics-placeholder')?.click()")
        # في العربية تُزاح عناصر طبقة القراءة أفقياً: اتجاهها ltr يطابق أماكنها بما على الشاشة (النص لا يتأثر)
        self.pg.add_style_tag(content='flt-semantics-host, flt-semantics-host * { direction: ltr !important; pointer-events: none !important; }')
        self.wait(2500)
        if self.find('وأضف لاحقاً', scroll=False):
            self.tap('وأضف لاحقاً')

    def close(self):
        if self.ctx:
            self.ctx.close()
            self.ctx = None

    def wait(self, ms=2500):
        self.pg.wait_for_timeout(ms)

    def nodes(self):
        return self.pg.evaluate(JS)

    def find(self, label, scroll=True):
        for i in range(9 if scroll else 1):
            all_ = [n for n in self.nodes() if label in n['t'] and 0 < n['y'] < 838]
            hits = [n for n in all_ if 0 < n['x'] < 390]
            if not hits and all_:   # خارج الشاشة أفقياً: اسحب شريط التبويبات
                self.pg.mouse.move(195, all_[0]['y'])
                self.pg.mouse.wheel(-250 if all_[0]['x'] > 390 else 250, 0)
                self.pg.mouse.wheel(0, 0)
                self.wait(900)
                if all_[0]['x'] > 390:
                    self.pg.mouse.move(120, all_[0]['y'])
                    self.pg.mouse.down()
                    self.pg.mouse.move(370, all_[0]['y'], steps=12)
                    self.pg.mouse.up()
                else:
                    self.pg.mouse.move(270, all_[0]['y'])
                    self.pg.mouse.down()
                    self.pg.mouse.move(20, all_[0]['y'], steps=12)
                    self.pg.mouse.up()
                self.wait(900)
                continue
            if hits:
                hits.sort(key=lambda n: (n['t'] != label, not n['b'], n['a']))
                return hits[0]
            if scroll:
                self.pg.mouse.move(195, 500)
                self.pg.mouse.wheel(0, 380 if i < 6 else -1200)
                self.wait(900)
        return None

    def see(self, label):
        for _ in range(3):
            n = self.find(label)
            if n:
                return n
            self.wait(2000)
        raise Fail('لم يظهر على الشاشة: «%s»' % label)

    def click(self, x, y, ms=2800):
        self.pg.mouse.move(x, y)
        self.pg.mouse.down()
        self.wait(130)
        self.pg.mouse.up()
        self.wait(ms)

    def tap(self, label):
        n = self.see(label)
        self.click(n['x'], n['y'])

    def top(self):
        self.pg.mouse.move(195, 500)
        self.pg.mouse.wheel(0, -5000)
        self.wait(1200)

    def shot(self, caption):
        f = '%s-%d.jpg' % (self.id, len(self.shots) + 1)
        self.pg.screenshot(path=os.path.join(OUT, f), type='jpeg', quality=72)
        self.shots.append({'file': f, 'cap': caption})


def check(cond, msg):
    if not cond:
        raise Fail(msg)


TESTS = []


def test(tid, sec, title, steps, expected):
    def deco(fn):
        TESTS.append({'id': tid, 'sec': sec, 'title': title, 'steps': steps, 'expected': expected, 'fn': fn})
        return fn
    return deco


def manual(tid, sec, title, steps, expected, why):
    TESTS.append({'id': tid, 'sec': sec, 'title': title, 'steps': steps, 'expected': expected, 'fn': None, 'why': why})


S = {}


def register(phone, name):
    c = api('POST', '/api/auth/otp', {'phone': phone})[1].get('devCode')
    st, j = api('POST', '/api/auth/verify', {'phone': phone, 'code': c, 'name': name})
    check(st == 200 and j.get('token'), 'تعذّر التسجيل: %s %s' % (st, j))
    me = api('GET', '/api/me', token=j['token'])[1]
    return j['token'], (me.get('user') or me).get('id')


def owner_segment(t, seg):
    t.open('towner')
    t.tap('الأشخاص')
    t.tap(seg)


def control_state(uid):
    return api('GET', '/api/admin/control/customer/%s' % uid, admin=True)[1]


def open_customer(t):
    n = t.see('نورة العميلة')
    t.click(318, n['y'] - 35)   # سطر الاسم أعلى البطاقة


def history_text(uid):
    return ' | '.join(h['text'] for h in control_state(uid).get('history', []))


def try_request(token):
    return api('POST', '/api/requests', {'craft': 'ac', 'lat': 21.54, 'lng': 39.17, 'desc': 'مكيف لا يبرد'}, token=token)


@test('N1', '١ · التسجيل وظهوره للمالك', 'عميل جديد يسجّل', ['ينشئ حساباً جديداً باسم «نورة العميلة»', 'يفتح التطبيق'], 'تظهر له الشاشة الرئيسية للعميل')
def n1(t):
    S['c'], S['cid'] = register('0500000101', 'نورة العميلة')
    t.open(S['c'])
    t.see('طلباتي')
    t.shot('شاشة العميلة الجديدة')


@test('N2', '١ · التسجيل وظهوره للمالك', 'المالك يرى المسجّلة ولم تطلب بعد', ['المالك: الأشخاص ← العملاء'], 'اسمها ظاهر مع «لم يطلب بعد»')
def n2(t):
    owner_segment(t, 'العملاء')
    t.see('نورة العميلة')
    t.see('لم يطلب بعد')
    t.shot('قائمة العملاء عند المالك')


@test('N3', '١ · التسجيل وظهوره للمالك', 'إشعار التسجيل في جرس المالك', ['المالك: يفتح الجرس'], 'سطر «سجّل عميل جديد» باسمها')
def n3(t):
    t.open('towner')
    t.tap('الإشعارات')
    t.see('سجّل عميل جديد')
    t.shot('جرس المالك')


@test('H1', '٢ · التحكم والسجل', 'الضغط على الاسم يفتح سجله', ['المالك: العملاء', 'يضغط على «نورة العميلة»'], 'تفتح شاشة التحكم وفيها «سجّل في التطبيق»')
def h1(t):
    owner_segment(t, 'العملاء')
    open_customer(t)
    t.see('سجّل في التطبيق')
    t.shot('سجلها')


@test('H2', '٢ · التحكم والسجل', 'إيقاف مؤقت من الشاشة', ['المالك: «أوقفه مؤقتاً»', 'يختار السبب «شكاوى العملاء»'], 'تظهر «موقوف مؤقتاً»، وطلبها يُرفض')
def h2(t):
    owner_segment(t, 'العملاء')
    open_customer(t)
    t.tap('أوقفه مؤقتاً')
    t.tap('شكاوى العملاء')
    check(control_state(S['cid']).get('status') == 'suspended', 'لم تتغير حالتها في الخادم')
    t.top()
    t.shot('بعد الإيقاف')
    owner_segment(t, 'العملاء')
    t.see('موقوف مؤقتاً')
    t.shot('البطاقة في قائمة العملاء')
    st, j = try_request(S['c'])
    check(st in (400, 403) and ('موقوف' in str(j) or st == 403), 'قُبل طلب حساب موقوف: %s %s' % (st, j))


@test('H3', '٢ · التحكم والسجل', 'إعادة التفعيل', ['المالك: «أعده للعمل» ثم «نعم»'], 'تعود تعمل، ويُكتب «أُعيد للعمل» في السجل')
def h3(t):
    owner_segment(t, 'العملاء')
    open_customer(t)
    t.tap('أعده للعمل')
    t.tap('نعم')
    check(control_state(S['cid']).get('status') == 'active', 'لم تعد مفعّلة')
    t.see('أُعيد للعمل')
    t.shot('السجل بعد التفعيل')


@test('H4', '٢ · التحكم والسجل', 'تحذف حسابها ثم تعود: السجل لا يضيع', ['العميلة تحذف حسابها', 'تسجّل بالرقم نفسه من جديد', 'المالك يفتح سجلها'], 'السجل فيه الإيقاف والتفعيل و«حذف حسابه بنفسه» و«عاد وسجّل من جديد»')
def h4(t):
    st, j = api('POST', '/api/me/delete', {'confirm': True}, token=S['c'])
    check(st == 200, 'تعذّر الحذف: %s' % j)
    S['c'], S['cid'] = register('0500000101', 'نورة العميلة')
    h = history_text(S['cid'])
    for w in ['أُوقف مؤقتاً', 'أُعيد للعمل', 'حذف حسابه بنفسه', 'عاد وسجّل من جديد']:
        check(w in h, 'ناقص من السجل: ' + w)
    owner_segment(t, 'العملاء')
    open_customer(t)
    t.see('عاد وسجّل من جديد')
    t.shot('السجل الكامل بعد العودة')
    t.see('حذف حسابه بنفسه')
    t.shot('بقية السجل')


@test('H5', '٢ · التحكم والسجل', 'الحظر ثم رفعه', ['المالك: «احظره» بسبب «احتيال»', 'يتأكد أن طلبها مرفوض', '«ارفع الحظر»'], 'محظورة ثم تعود تعمل')
def h5(t):
    owner_segment(t, 'العملاء')
    open_customer(t)
    t.tap('احظره')
    t.tap('احتيال')
    check(control_state(S['cid']).get('status') == 'banned', 'لم تُحظر')
    t.top()
    t.shot('محظورة')
    check(try_request(S['c'])[0] == 403, 'قُبل طلب محظورة')
    t.tap('ارفع الحظر')
    t.tap('نعم')
    check(control_state(S['cid']).get('status') != 'banned', 'لم يُرفع الحظر')
    if control_state(S['cid']).get('status') == 'suspended':
        t.top()
        t.tap('أعده للعمل')
        t.tap('نعم')
    t.top()
    t.shot('بعد رفع الحظر')


@test('S1', '٣ · الفني والمحل', 'المالك يرى الفني المنتظر', ['المالك: الأشخاص ← فني'], '«ماجد المنتظر» ومحله لم يقبله بعد')
def s1(t):
    owner_segment(t, 'فني')
    t.see('ماجد المنتظر')
    t.see('لم يقبله بعد')
    t.shot('بطاقة الفني المنتظر')


@test('S2', '٣ · الفني والمحل', 'المحل يقبل الفني', ['صاحب المحل يفتح التطبيق', 'بطاقة السكرتير ← «اقبله»'], 'يصير الفني موثّقاً')
def s2(t):
    t.open('tshop')
    t.shot('قبل القبول: بطاقة السكرتير')
    t.see('ماجد المنتظر')
    t.tap('اقبله')   # بطاقة السكرتير (2026-12-10): الإجراء الأفضل بضغطة
    if t.find('نعم', scroll=False):
        t.tap('نعم')
    p = api('GET', '/api/admin/people/worker', admin=True)[1]['items']
    m = next(x for x in p if x['name'] == 'ماجد المنتظر')
    check(m.get('state') in ('linked', 'tasked'), 'لم يصر مرتبطاً: %s' % m.get('state'))
    t.shot('بعد القبول')


@test('M1', '٤ · المحل والمشرف', 'محل بلا مشرف: بطاقته تقول ذلك', ['المالك: الأشخاص ← محل'], '«بلا مشرف» وزر «اربطه بمشرف»، وبطاقة في «اليوم»')
def m1(t):
    t.open('towner')
    t.see('بلا مشرف')   # مهمة السكرتير: «محل … بلا مشرف»
    t.shot('«اليوم» عند المالك')
    t.tap('الأشخاص')
    t.tap('محل')
    t.see('بلا مشرف')
    t.see('اربطه بمشرف')
    t.shot('بطاقة المحل')


@test('M2', '٤ · المحل والمشرف', 'ترشيح المشرفين: الأقرب أولاً', ['المالك: «اربطه بمشرف»', 'يختار «سعد المشرف»'], 'القائمة مرتبة بالمسافة، ثم «بانتظار قبول سعد»')
def m2(t):
    owner_segment(t, 'محل')
    t.tap('اربطه بمشرف')
    a, b = t.see('سعد المشرف'), t.see('بدر المشرف')
    check(a['y'] < b['y'], 'الأقرب ليس أولاً')
    t.shot('المرشحون')
    t.tap('سعد المشرف')
    t.see('بانتظار قبول')
    t.shot('بعد الاختيار')


@test('M3', '٤ · المحل والمشرف', 'المشرف يقبل الإشراف', ['المشرف: «اليوم» ← بطاقة السكرتير', 'يضغط «اقبله»'], 'يصير «مشرفه: سعد المشرف»')
def m3(t):
    t.open('tsup')
    a = t.see('ينتظر قبولك')   # مهمة السكرتير: «محل … ينتظر قبولك مشرفاً له»
    b = t.find('أضف محلاً', scroll=False)
    check(not b or a['y'] < b['y'], 'طلب القبول ليس أولاً')
    t.shot('«اليوم» عند المشرف')
    t.tap('اقبله')
    t.wait(2500)
    t.tap('الأشخاص')
    t.see('مشرفه: سعد المشرف')
    t.shot('بعد القبول')


@test('M4', '٤ · المحل والمشرف', 'بطاقة المشرف عند المالك', ['المالك: الأشخاص ← مشرف'], 'محلاته ١ واسم المحل')
def m4(t):
    owner_segment(t, 'مشرف')
    t.see('محل البرد')
    t.shot('بطاقة المشرف')


@test('P1', '٥ · المال', 'تسجيل استلام العمولة', ['المالك: الأشخاص ← فني ← «تحكّم» لسالم', '«استلمتُ منه ٥ ريال» ثم «نعم استلمت»'], 'يختفي المستحق')
def p1(t):
    owner_segment(t, 'فني')
    api_w = api('GET', '/api/admin/control/worker/w1', admin=True)[1]
    check((api_w.get('dues') or {}).get('amount') == 5, 'لا مستحق في البداية: %s' % api_w.get('dues'))
    n = t.see('سالم الفني')
    btns = sorted((x for x in t.nodes() if x['t'] == 'تحكّم' and x['y'] > n['y']), key=lambda x: x['y'])
    if not btns:
        t.pg.mouse.wheel(0, 300)
        t.wait(1200)
        n = t.see('سالم الفني')
        btns = sorted((x for x in t.nodes() if x['t'] == 'تحكّم' and x['y'] > n['y']), key=lambda x: x['y'])
    check(btns, 'لا زر تحكّم')
    t.click(btns[0]['x'], btns[0]['y'])
    n = t.see('استلمت')
    for _ in range(3):   # البطاقة صارت أطول (زر «الخط الزمني»): الزر قد يقع خلف الشريط السفلي فنمرّر حتى يظهر
        if n['y'] < 700: break
        t.pg.mouse.move(195, 500); t.pg.mouse.wheel(0, 300); t.wait(900); n = t.see('استلمت')
    t.shot('قبل: عليه ٥ ريال')
    t.click(n['x'], n['y'])
    t.tap('نعم استلمت')
    check(not api('GET', '/api/admin/control/worker/w1', admin=True)[1].get('dues'), 'المستحق باقٍ')
    t.shot('بعد التسجيل')


@test('E1', '٧ · العين', 'المالك يرى الخط الزمني لفني: شاشاته وضغطاته وضغطته الميتة', ['الفني يستعمل التطبيق (أحداث تصل للخادم)', 'المالك: الأشخاص ← فني ← «الخط الزمني»'], 'ملخص بالأرقام وسطور ملوّنة: فتح شاشة، ضغط، ضغطات متكررة بلا استجابة بالأحمر')
def e1(t):
    now = int(time.time() * 1000)
    ev = [{'k': 'screen', 'n': 'الرئيسية', 't': now - 60000}, {'k': 'tap', 'n': 'tab_requests', 't': now - 55000}, {'k': 'screen', 'n': 'الطلبات', 't': now - 54000},
          {'k': 'tap', 'n': 'accept', 't': now - 30000}, {'k': 'tap', 'n': 'accept', 't': now - 29000}, {'k': 'tap', 'n': 'accept', 't': now - 28000},
          {'k': 'idle', 'n': 'الطلبات', 't': now - 5000}]
    st, j = api('POST', '/api/eye', {'did': 'e2edevice0001', 'ver': '1.7', 'ev': ev}, token='tw')
    check(st == 200, 'تعذّر إرسال الأحداث: %s %s' % (st, j))
    owner_segment(t, 'فني')
    n = t.see('سالم الفني')
    more = sorted((x for x in t.nodes() if x['t'] == 'المزيد' and n['y'] < x['y'] < 700), key=lambda x: x['y'])
    if more:
        t.click(more[0]['x'], more[0]['y'])   # الأزرار الثانوية خلف «المزيد»
    n = t.see('سالم الفني')
    btns = sorted((x for x in t.nodes() if x['t'] == 'الخط الزمني' and x['y'] > n['y']), key=lambda x: x['y'])
    if not btns:
        t.pg.mouse.move(195, 500); t.pg.mouse.wheel(0, 300); t.wait(1000)
        n = t.see('سالم الفني')
        btns = sorted((x for x in t.nodes() if x['t'] == 'الخط الزمني' and x['y'] > n['y']), key=lambda x: x['y'])
    check(btns, 'لا زر الخط الزمني')
    t.shot('بطاقة الفني وزر «الخط الزمني»')
    t.click(btns[0]['x'], btns[0]['y'])
    t.see('ضغطات متكررة بلا استجابة')
    t.see('فتح شاشة')
    t.shot('الخط الزمني: الضغطة الميتة بالأحمر')


@test('K1', '٦ · الطلب', 'العميلة تطلب، والمالك يرى الطلب', ['العميلة ترسل طلب تكييف', 'المالك يفتح «الطلبات»'], 'الطلب ظاهر عند الاثنين')
def k1(t):
    st, j = try_request(S['c'])
    check(st == 200, 'تعذّر الطلب: %s %s' % (st, j))
    t.open(S['c'])
    t.tap('طلباتي')
    t.shot('طلباتي عند العميلة')
    t.open('towner')
    t.tap('الطلبات')
    t.see('مكيف لا يبرد')
    t.shot('الطلبات عند المالك')


@test('T1', '٦ · الطلب', 'الطلب محادثة: المالك يرى العروض بأسماء أصحابها ومن عليه الدور', ['طلب تجريبي عليه خمسة عروض', 'المالك: الطلبات ← يفتح الطلب'], 'محادثة فيها خمسة عروض بأسماء أصحابها وشريط «الدور على العميل»')
def t1(t):
    st, j = api('POST', '/api/admin/try/offers', {}, admin=True)   # طلب تجريبي عليه خمسة عروض بأسماء أصحابها
    check(st == 200, 'تعذّر تجهيز العروض: %s %s' % (st, j))
    t.open('towner')
    t.tap('الطلبات')
    t.tap('إظهار طلبات الاختبار والمراجعة')
    t.tap('تسريب ماء')
    t.see('الدور على')
    t.see('أحمد (تجربة) · فني')
    t.shot('الطلب كمحادثة: عروض بأسماء أصحابها والدور على العميل')
    t.pg.mouse.move(195, 500); t.pg.mouse.wheel(0, 400); t.wait(1000)
    t.shot('بقية العروض')


def screen(tid, title, token, taps, expect, caption):
    @test(tid, '٧ · شاشات الأدوار', title, ['يدخل بحسابه'] + ['يضغط «%s»' % x for x in taps], 'تفتح الشاشة وفيها «%s»' % expect)
    def run(t, token=token, taps=taps, expect=expect, caption=caption):
        t.open(token)
        for x in taps:
            t.tap(x)
        t.see(expect)
        t.shot(caption)


@test('V12', '٧ · الأدوار', 'المالك يعمل من «اليوم»: بطاقة المحل بكل إجراءاتها', ['اليوم ← محل', '«تحكّم» داخل البطاقة'], 'التوقيف والحذف في البطاقة نفسها')
def v12(t):
    t.open('towner')
    t.wait(1500)
    t.tap('الأشخاص')   # أقسام الأشخاص (مشرف/محل/فني) هنا، لا في «اليوم» الذي يتغير بحسب المهام
    t.wait(1500)
    t.tap('محل')
    t.wait(2500)
    t.shot('المحلات')
    t.tap('تحكّم')
    t.wait(2500)
    t.shot('كل الإجراءات في البطاقة')


screen('V1', 'المالك: المزيد', 'towner', ['المزيد'], 'الفريق وصلاحياته', 'المزيد')
screen('V2', 'المالك: كل المسجلين', 'towner', ['الأشخاص', 'العملاء', 'كل المسجلين'], 'سعد المشرف', 'كل المسجلين')
@test('V10', '٧ · شاشات الأدوار', 'كل المسجلين بأدوارهم الصحيحة', ['المالك: الأشخاص ← كل المسجلين'], 'صاحب المحل «محل» وصاحب المؤسسة «مؤسسة» لا «عميل»')
def v10(t):
    t.open('towner')
    for x in ['الأشخاص', 'العملاء', 'كل المسجلين']:
        t.tap(x)
    for who, role in [('صاحب محل البرد', 'محل ·'), ('صاحب مؤسسة', 'مؤسسة ·')]:
        n = t.see(who)
        check(role in n['t'], '%s ظهر هكذا: %s' % (who, n['t']))
    t.shot('أدوار المسجلين')


screen('V3', 'صاحب المحل: صفحته', 'tshop', [], 'جهّز محلك للطلبات', 'صفحة المحل')
@test('S3', '٣ · الفني ومحله', 'صاحب المحل يضيف فنياً بخطوة', ['فريقي ← أضف فنيين', 'أكتب الاسم والرقم ← أضف وأرسل'], 'يُضاف بلا طلب إكمال ملف، وفي بطاقته «أرسل الفيديو التعريفي»')
def s3(t):
    t.open('tshop')
    t.tap('فريقي')
    t.tap('أضف فنيين')
    t.tap('أكتب الاسم والرقم')
    t.pg.keyboard.type('Majed', delay=60)   # المؤشر في خانة الاسم تلقائياً
    t.pg.keyboard.press('Tab')
    t.wait(800)
    t.pg.keyboard.type('0555123456', delay=60)
    t.wait(500)
    t.shot('الاسم والجوال')
    t.tap('أضف وأرسل')
    t.wait(3000)
    t.shot('بعد «أضف وأرسل»')
    check(not t.find('أكمل ملفك', scroll=False), 'طلب إكمال الملف')
    if t.find('نعم، أرسلتها', scroll=False):
        t.tap('لا، لم أرسل')
    t.see('أرسل الفيديو التعريفي')
    t.shot('بطاقة الفني وفيها خطوة الفيديو')


@test('V11', '٧ · شاشات الأدوار', 'رئيسية المحل لوحة متابعة', ['يدخل صاحب المحل'], '«فريقك الآن» أعلى الشاشة بالمتصل وغير المتصل')
def v11(t):
    t.open('tshop')
    t.see('فريقك الآن')
    check(not t.find('وضع العميل', scroll=False), 'زر العميل ظاهر')
    t.shot('فريقك الآن')


@test('V13', '٣ · الفني ومحله', 'الدعوة داخل التطبيق ثلاث خطوات', ['فريقي ← أضف فنيين ← أضف وأرسل'], 'نافذة «أكمل الإرسال»: الرسالة ثم الفيديو التعريفي ثم فيديو المهام')
def v13(t):
    t.open('tshop', app=True)
    t.tap('فريقي')
    t.tap('أضف فنيين')
    t.tap('أكتب الاسم والرقم')
    t.pg.keyboard.type('Nabil', delay=60)
    t.pg.keyboard.press('Tab')
    t.wait(800)
    t.pg.keyboard.type('0555123457', delay=60)
    t.wait(500)
    t.tap('أضف وأرسل')
    t.wait(4000)
    t.see('أكمل الإرسال')
    t.see('فيديو المهام')
    t.shot('خطوات الإرسال')


screen('V4', 'صاحب المحل: المزيد', 'tshop', ['المزيد'], 'كشف الحساب', 'المزيد')
screen('V5', 'المؤسسة: عمالها', 'test', [], 'سالم الفني', 'عمال المؤسسة')
screen('V6', 'الفني: شاشته', 'tw', [], 'متصل', 'شاشة الفني')
@test('V7', '٧ · شاشات الأدوار', 'المشرف: العاجل قبل «أضف محلاً»', ['يدخل المشرف بحسابه وهناك طلب يحتاج تدخله'], '«طلبات تحتاج تدخلك» فوق «أضف محلاً»')
def v7(t):
    t.open('tsup')
    a = t.see('السكرتير')   # 2026-12-10: العاجل صار بطاقة السكرتير أعلى «اليوم»
    b = t.find('أضف محلاً', scroll=False)
    check(not b or a['y'] < b['y'], '«أضف محلاً» فوق العاجل')
    t.shot('اليوم')


screen('V8', 'المالية: اليوم', 'tfin', [], 'اليوم', 'المالية')
screen('V9', 'المسوّق: عمله', 'tmkt', [], 'عملي', 'المسوّق')

# ---------- قصة الشكوى كاملة ----------
PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=='
Q = {}


def ok(r, what):
    check(r[0] == 200, '%s: %s %s' % (what, r[0], r[1].get('error')))
    return r[1]


def make_job(phone, name, desc):
    ct, uid = register(phone, name)
    ok(api('POST', '/api/worker/online', {'online': True, 'lat': 21.541, 'lng': 39.171}, token='tw'), 'متصل')
    rq = ok(api('POST', '/api/requests', {'craft': 'ac', 'lat': 21.54, 'lng': 39.17, 'desc': desc}, token=ct), 'طلب')['id']
    ok(api('POST', '/api/worker/requests/%s/offer' % rq, {'etaMin': 10, 'price': 120}, token='tw'), 'عرض')
    offer = ok(api('GET', '/api/requests/%s' % rq, token=ct), 'قراءة')['offers'][0]['id']
    ok(api('POST', '/api/requests/%s/accept' % rq, {'offerId': offer}, token=ct), 'قبول')
    for st in ('enroute', 'arrived', 'inspecting'):
        ok(api('POST', '/api/worker/requests/%s/status' % rq, {'status': st, 'lat': 21.54, 'lng': 39.17}, token='tw'), st)
    svc = subprocess.check_output(['node', '-e', "console.log(require('./lib/catalog').ac[0].id)"], cwd=SERVER, text=True).strip()
    ok(api('POST', '/api/worker/requests/%s/bill' % rq, {'bill': [{'id': svc, 'qty': 1}]}, token='tw'), 'فاتورة')
    ok(api('POST', '/api/requests/%s/bill' % rq, {'approve': True}, token=ct), 'موافقة')
    ok(api('POST', '/api/worker/requests/%s/closing' % rq, {'result': 'done', 'photo': PHOTO, 'text': 'نظفت الفلتر وعبأت الغاز'}, token='tw'), 'تقرير')
    ok(api('POST', '/api/worker/requests/%s/status' % rq, {'status': 'awaiting_payment'}, token='tw'), 'إنهاء')
    ok(api('POST', '/api/worker/requests/%s/status' % rq, {'status': 'done', 'cashReceived': True}, token='tw'), 'دفع')
    return ct, rq


def threads(t, token, path, caption):
    t.open(token)
    for label in path:
        t.tap(label)
    t.see('هند الشاكية')
    t.shot(caption)


def open_thread(t, caption):
    t.tap('هند الشاكية')
    t.wait(2000)
    t.shot(caption)


STORY = '٨ · قصة شكوى من أولها لآخرها'


@test('Q1', STORY, 'طلبان ناجح وضعيف، ثم شكوى العميلة', ['يطلب العميل، يصل الفني ويصلح ويقبض', 'العميلة: «ما انحلت»'], 'تصل الشكوى للمحل أولاً')
def q1(t):
    for phone, name, stars in (('0555000301', 'ريم الراضية', 5), ('0555000302', 'خالد المنزعج', 2)):
        ct, rq = make_job(phone, name, 'مكيف لا يبرد')
        ok(api('POST', '/api/requests/%s/review' % rq, {'workerRating': stars, 'shopRating': stars}, token=ct), 'تقييم')
    Q['ct'], Q['rq'] = make_job('0555000303', 'هند الشاكية', 'المكيف يسرّب ماء')
    ok(api('POST', '/api/me/case/%s/msg' % Q['rq'], {'text': 'رجع التسريب بعد ساعة والسجاد تبلل'}, token=Q['ct']), 'رسالة')
    ok(api('POST', '/api/requests/%s/solved' % Q['rq'], {'solved': False, 'text': 'رجع التسريب'}, token=Q['ct']), 'ما انحلت')
    threads(t, 'tshop', ['المزيد', 'محادثات الطلبات'], 'المحل: المحادثات ملوّنة')
    open_thread(t, 'المحل يقرأ المحادثة من أولها')


@test('Q1b', STORY, 'ملف الإجراء: قائمة عليّ الدور ثم الملف ببطاقة المطلوب الآن', ['المالك: الطلبات ← الشكاوى: عليّ الدور', 'يفتح الملف'], 'بطاقة «المطلوب الآن» وشريط الخطوات والخط الزمني')
def q1b(t):
    t.open('towner')
    t.tap('الطلبات')
    t.tap('الشكاوى: عليّ الدور')
    t.see('بانتظار غيري')
    t.shot('قائمة الشكاوى: بانتظار غيري مع حلقة الوقت')
    t.tap('الدور على المحل')
    t.see('المطلوب منك الآن')
    t.see('الخط الزمني')
    t.shot('ملف الإجراء: المطلوب الآن والخط الزمني')


@test('Q2', STORY, 'المحل يصلح، فيفشل، فيعوّض، فلا ترضى', ['إصلاح من الفني نفسه', 'لم ينفع: بديل أو تعويض', 'العميلة تصعّد'], 'يصل الملف لمشرف الحي')
def q2(t):
    tk = lambda: ok(api('GET', '/api/partner/%s/tickets' % ('a' * 32)), 'بلاغات المحل')['items'][0]
    solve = lambda body: ok(api('POST', '/api/partner/%s/tickets/%s/resolve' % ('a' * 32, tk()['id']), body), 'حل المحل')
    again = lambda text: ok(api('POST', '/api/requests/%s/ticket' % Q['rq'], {'text': text}, token=Q['ct']), 'تصعيد')
    solve({'action': 'redo_same'})
    ok(api('POST', '/api/me/case/%s/msg' % Q['rq'], {'text': 'أبشري، أمر عليك العصر'}, token='tw'), 'رد الفني')
    again('جاء وما تغير شيء')
    check(tk()['status'] == 'open_supervisor' and tk()['noSame'], 'لم يعد للمحل بدرجة البديل')
    solve({'action': 'compensate', 'amount': 20, 'note': 'تعويض عن السجاد'})
    again('20 ريال لا تكفي')
    check(tk()['status'] == 'open_area', 'لم يصل مشرف الحي: %s' % tk()['status'])
    t.open('tw')
    t.see('محادثة الشكوى')
    t.shot('الفني: شكوى على عمله')
    t.tap('محادثة الشكوى')
    t.wait(2000)
    t.shot('الفني يقرأ المحادثة')


@test('Q3', STORY, 'مشرف الحي يقرأ ويقترح ولا يقرر', ['المزيد ← الوارد ← محادثات الطلبات', 'اقترح حلاً'], 'يُرفع للمالك مع الاقتراح')
def q3(t):
    threads(t, 'tsup', ['المزيد', 'الوارد', 'محادثات الطلبات'], 'المشرف: القائمة')
    open_thread(t, 'المشرف يقرأ الملف')
    t.tap('اقترح حلاً')
    t.tap('استرداد مبلغ')
    t.click(195, 385, 1200)   # خانة المبلغ (تسميتها لا تظهر لقارئ الشاشة)
    t.pg.keyboard.type('100', delay=60)
    t.wait(800)
    t.shot('اقتراح المشرف')
    t.tap('ارفعه للإدارة')
    t.see('اقتراح سعد المشرف')
    t.shot('رُفع للإدارة')


@test('Q4', STORY, 'الكفيل يطّلع فقط', ['البلاغات ← محادثات طلبات عمالك'], 'يرى كل طلبات عماله ولا يكتب')
def q4(t):
    threads(t, 'test', ['البلاغات', 'محادثات طلبات عمالك'], 'الكفيل: طلبات عماله')
    open_thread(t, 'الكفيل: قراءة بلا خانة كتابة')
    check(not t.find('اكتب رسالة', scroll=False), 'للكفيل خانة كتابة')


@test('Q4b', STORY, 'ملف الإجراء عند المالك: الأدلة والحل المقترح والخيارات المرتبة', ['المالك: الشكاوى: عليّ الدور', 'يفتح الملف ويمرّر'], 'خيارات مرتبة بالأفضل مع الأثر ومبلغ مقترح')
def q4b(t):
    t.open('towner')
    t.tap('الطلبات')
    t.tap('الشكاوى: عليّ الدور')
    t.see('عليك الدور')
    t.shot('قائمة الشكاوى: عليك الدور')
    t.tap('عليك الدور')
    t.see('المطلوب منك الآن')
    t.shot('ملف الإجراء عند المالك: أعلى الملف')
    t.pg.mouse.move(195, 500)
    t.pg.mouse.wheel(0, 420)
    t.wait(900)
    t.shot('الأدلة قبل/بعد والخيارات')
    t.pg.mouse.wheel(0, 420)
    t.wait(900)
    t.shot('الخيارات المرتبة والأثر والمبلغ المقترح')


@test('Q5', STORY, 'المالك يقرر', ['محادثات الطلبات ← الملف', 'قرار وإغلاق ← ملف الإجراء ← أعتمد'], 'القرار يظهر للجميع في المحادثة')
def q5(t):
    threads(t, 'towner', ['المزيد', 'محادثات الطلبات'], 'المالك: الكل')
    open_thread(t, 'المالك: الاقتراح وزر الإذن للكفيل')
    t.tap('قرار')   # «قرار وإغلاق» يفتح ملف الإجراء (لا جدول البلاغات القديم)
    t.wait(2500)
    t.shot('ملف الإجراء عند المالك')
    t.tap('أعتمد')
    t.wait(1200)
    t.shot('خيار الاعتماد بمبلغه وتقسيمه')
    t.tap('نفّذ')
    t.wait(3000)
    items = ok(api('GET', '/api/admin/tickets?status=all', admin=True), 'بلاغات')['items']
    check(any(x['status'] == 'upheld' for x in items), 'لم يثبت القرار')
    threads(t, 'tshop', ['المزيد', 'محادثات الطلبات'], 'بعد القرار عند المحل')
    open_thread(t, 'المحادثة بقرارها')


@test('Q6', STORY, 'العميلة ترى الحل لا الملاحظات الداخلية', ['تفتح التطبيق'], 'ترى حالة بلاغها والقرار')
def q6(t):
    t.open(Q['ct'])
    t.wait(2000)
    t.shot('شاشة العميلة')
    t.tap('عرض طلبي الحالي')
    t.wait(2000)
    t.shot('طلبها وحالة البلاغ')
    t.open('tw')
    t.wait(2000)
    t.shot('شاشة الفني بعد القرار')
    v = ok(api('GET', '/api/me/case/%s' % Q['rq'], token=Q['ct']), 'ملف العميلة')
    check(not v.get('proposal') and 'اقترح' not in json.dumps(v['items'], ensure_ascii=False), 'العميلة ترى اقتراح المشرف')


MAP = '٩ · خريطة قنوات التواصل (للشرح)'


@test('C1', MAP, 'راسلنا: العميل يكتب للإدارة بلا طلب', ['العميل: ⋮ ← راسلنا'], 'محادثة الدعم برد الإدارة')
def c1(t):
    ct, uid = register('0555000309', 'سلمى المستفسرة')
    Q['sct'], Q['suid'] = ct, uid
    ok(api('POST', '/api/support', {'text': 'السلام عليكم، كم تكلفة تنظيف المكيف؟'}, token=ct), 'رسالة دعم')
    ok(api('POST', '/api/admin/support/%s' % uid, {'text': 'وعليكم السلام، تبدأ من 120 ريال حسب العدد'}, admin=True), 'رد الإدارة')
    t.open(ct)
    t.wait(2000)
    t.shot('واجهة العميل: مكان «راسلنا» في القائمة')
    t.tap('قائمة التطبيق')
    t.wait(1000)
    t.shot('قائمة ⋮ وفيها راسلنا')
    t.tap('راسلنا')
    t.wait(2500)
    t.shot('محادثة راسلنا مع الإدارة')


@test('C2', MAP, '«الرسائل»: صندوق واحد لكل دور', ['المالك: الرسائل', 'المشرف: الرسائل', 'العميلة: الرسائل'], 'راسلنا مثبّتة ثم محادثة لكل طلب، والشكوى شارة على طلبها')
def c2(t):
    t.open('towner')
    t.tap('الرسائل')
    t.wait(2500)
    t.shot('المالك: الرسائل (كل عميل راسلنا سطر، ثم الطلبات)')
    t.open('tsup')
    t.tap('الرسائل')
    t.wait(2500)
    t.shot('المشرف: الرسائل')
    t.open(Q['ct'])
    t.tap('الرسائل')
    t.wait(2500)
    t.shot('العميلة: الرسائل')


@test('C3', MAP, 'محادثة الطلب: بطاقات الإجراءات، والتسلسل، وشريط الدور', ['العميلة: الرسائل ← طلبها', 'تبويب التسلسل', 'المشرف: الطلب نفسه'], 'البطاقات داخل المحادثة، والتسلسل تصميم مستقل، وأزرار الدور بضغطة')
def c3(t):
    t.open(Q['ct'])
    t.tap('الرسائل')
    t.wait(2000)
    t.tap('مكيفات')
    t.wait(3000)
    t.shot('العميلة: المحادثة ببطاقاتها')
    t.pg.mouse.move(195, 400)
    t.pg.mouse.wheel(0, -900)
    t.wait(900)
    t.shot('العميلة: أعلى المحادثة')
    t.tap('التسلسل')
    t.wait(2000)
    t.shot('التسلسل الزمني')
    t.open('tsup')
    t.tap('الرسائل')
    t.wait(2000)
    t.tap('هند الشاكية')
    t.wait(3000)
    t.shot('المشرف: المحادثة وشريط إجراءاته')


@test('C7', MAP, 'المراسلة الخاصة داخل الطلب، وصفحة لكل عميل في راسلنا', ['العميلة: الطلب ← صورة الفني', 'الفني: الرسائل ← الخاصة', 'المالك: الرسائل ← سلمى'], 'محادثة خاصة بشكل واتساب، تحت طلبها، وصفحة مستقلة لكل عميل')
def c7(t):
    st, j = api('GET', '/api/me/case/%s/dm' % Q['rq'], token=Q['ct'])
    w = [x['party'] for x in j.get('people', []) if x['party'].startswith('t.')]
    check(st == 200 and w, 'المشاركون')
    ok(api('POST', '/api/me/case/%s/dm/%s' % (Q['rq'], w[0]), {'text': 'سالم، الماء ينقط من الوحدة الداخلية بعد الإصلاح'}, token=Q['ct']), 'رسالة خاصة')
    t.open(Q['ct'])
    t.tap('الرسائل')
    t.wait(2000)
    t.shot('العميلة: الخاصة تحت طلبها')
    t.tap('مكيفات')
    t.wait(3000)
    t.top()
    t.shot('محادثة الطلب: صور المشاركين أعلاها، والإجراء باسم فاعله')
    t.tap('سالم الفني')
    t.wait(2500)
    t.shot('العميلة ← الفني: محادثة خاصة')
    t.open('tw')
    t.tap('الرسائل')
    t.wait(2500)
    t.shot('الفني: الخاصة تحت الطلب بغير المقروء')
    t.tap('خاص · العميل')
    t.wait(2500)
    t.shot('الفني يقرأ الخاصة')
    t.open('towner')
    t.tap('الرسائل')
    t.wait(2500)
    t.shot('المالك: كل عميل راسلنا سطر مستقل')
    t.tap('سلمى المستفسرة')
    t.wait(2500)
    t.shot('المالك: محادثة سلمى كاملة بشكل واتساب')


@test('C4', MAP, 'العميلة: الطلب وخطه الزمني وملف الطلب والمحادثة', ['العميلة: طلبي الحالي', 'ملف الطلب والمحادثة', 'تبويبات الزيارات والمال'], 'كل شاشة طلب عند العميل')
def c4(t):
    t.open(Q['ct'])
    t.wait(2000)
    t.tap('عرض طلبي الحالي')
    t.wait(2000)
    t.shot('شاشة الطلب: الحالة والخط الزمني')
    t.pg.mouse.move(195, 500)
    t.pg.mouse.wheel(0, 500)
    t.wait(900)
    t.shot('شاشة الطلب: أسفلها')
    t.tap('ملف الطلب والمحادثة')
    t.wait(2500)
    t.shot('ملف الطلب: المحادثة')
    t.tap('الزيارات')
    t.wait(1500)
    t.shot('ملف الطلب: الزيارات')
    t.tap('المال')
    t.wait(1500)
    t.shot('ملف الطلب: المال')


@test('C5', MAP, 'العميل يحوّل طلباً لشكوى', ['طلب منتهٍ ← ملف الطلب ← تحويل لشكوى'], 'نافذة اختيار نوع الشكوى')
def c5(t):
    ct, rq = make_job('0555000308', 'ماجد المعترض', 'سخان لا يسخن')
    t.open(ct)
    t.wait(2000)
    t.tap('عرض طلبي الحالي')
    t.wait(2000)
    t.tap('ملف الطلب والمحادثة')
    t.wait(2500)
    t.shot('ملف الطلب وزر تحويل لشكوى')
    t.tap('تحويل لشكوى')
    t.wait(1500)
    t.shot('نافذة تحويل لشكوى')


@test('C6', MAP, 'الفني: قنواته', ['الفني يفتح التطبيق', 'محادثة الطلب'], 'ما يراه الفني')
def c6(t):
    t.open('tw')
    t.wait(2500)
    t.shot('الفني: الشاشة الرئيسية')
    t.tap('الطلبات')
    t.wait(2000)
    t.shot('الفني: طلباته')


manual('X1', '٨ · يحتاج جوالك (لا يُنفَّذ آلياً)', 'الدخول بحساب Google أو Apple', ['سجّل خروجاً ثم ادخل بحساب Google'], 'تدخل ولا ترجع لشاشة الدخول', 'قوقل وآبل لا يسمحان بدخول آلي')
manual('X2', '٨ · يحتاج جوالك (لا يُنفَّذ آلياً)', 'وصول الإشعار على الجوال', ['سجّل حساباً جديداً من جوال آخر'], 'يرن إشعار على جوال المالك', 'لا جوال حقيقي في الاختبار (أكدتَ وصوله في ٧ ديسمبر قبل هذا الإصدار)')
manual('X3', '٨ · يحتاج جوالك (لا يُنفَّذ آلياً)', 'رابط الدعوة يفتح التطبيق', ['أرسل رابط دعوة لنفسك وافتحه'], 'يفتح التطبيق ويربطك', 'يعتمد على الجوال والمتجر')

results = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for x in TESTS:
        r = {k: x[k] for k in ('id', 'sec', 'title', 'steps', 'expected')}
        if x['fn'] is None:
            r.update(status='manual', detail=x['why'], shots=[])
        else:
            t = T(b, x['id'])
            try:
                x['fn'](t)
                r.update(status='pass', detail='')
            except Exception as e:
                r.update(status='fail', detail=str(e)[:300])
                traceback.print_exc()
                try:
                    t.shot('الشاشة لحظة الفشل')
                    open(os.path.join(OUT, x['id'] + '-nodes.txt'), 'w').write('\n'.join('%d,%d %s' % (n['x'], n['y'], n['t']) for n in t.nodes()))
                except Exception:
                    pass
            r['shots'] = t.shots
            t.close()
        print(r['id'], r['status'], r['detail'], flush=True)
        results.append(r)
    b.close()
srv.terminate()
boot = open(os.path.join(SERVER, 'public', 'index.html')).read()
m = re.search(r'flutter_bootstrap\.js\?v=(\w+)', boot)
json.dump({'at': int(time.time() * 1000), 'version': os.environ.get('UI_VERSION') or (m.group(1) if m else ''), 'tests': results},
          open(os.path.join(OUT, 'results.json'), 'w'), ensure_ascii=False)
print('E2E_DONE', sum(r['status'] == 'pass' for r in results), 'pass', sum(r['status'] == 'fail' for r in results), 'fail')
