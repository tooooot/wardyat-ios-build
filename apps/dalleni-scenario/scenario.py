#!/usr/bin/env python3
# سيناريو مصوَّر على الجوالات الخمسة (طلب المالك 2026-12-11): نسخة معزولة ببيانات وهمية، خمسة جوالات حقيقية للتطبيق،
# ضغط وكتابة حقيقيان، ولقطة لكل جوال بعد كل خطوة. يكتب events.json ولقطات PNG، ثم يصنع render.py الفيديو منها.
# الاستعمال: python3 scenario.py <مجلد الخادم> <مجلد الإخراج>
import hashlib, json, os, subprocess, sys, time, traceback, urllib.request
from playwright.sync_api import sync_playwright

SERVER = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2])
PORT = 8080; SEC = 'a' * 24; PREV = 'scn-prev'
PC = hashlib.sha256(('preview:' + PREV).encode()).hexdigest()[:24]
ROLES = ['customer', 'worker', 'shop', 'area', 'owner']
LOC = {'latitude': 21.5433, 'longitude': 39.1728}
os.makedirs(OUT, exist_ok=True)
DB = os.path.join(OUT, '..', 'scn-db'); os.makedirs(DB, exist_ok=True)
json.dump({'users': {}, 'sessions': {}, 'workers': {}, 'shops': {}, 'partners': {}, 'requests': {}, 'referrals': {}, 'otps': {}, 'outbox': [], 'seq': 0,
           'ledger': [], 'invites': {}, 'audit': [], 'staff': {}, 'districts': {'d1': {'id': 'd1', 'name': 'الفيصلية', 'lat': 21.545, 'lng': 39.172}}},
          open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)
open(os.path.join(DB, 'lab5_secret'), 'w').write(SEC)
env = dict(os.environ, DB_FILE=os.path.join(DB, 'db.json'), ADMIN_KEY='scn-key', APP_PREVIEW_KEY=PREV, AUTH_SECRET='scn', BASE_URL=f'http://127.0.0.1:{PORT}',
           PORT=str(PORT), DEV_OTP='1', EXPANSION='0', SECRETARY='0')
srv = subprocess.Popen(['node', 'server.js'], cwd=SERVER, env=env, stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
for _ in range(60):
    try:
        urllib.request.urlopen(f'http://127.0.0.1:{PORT}/healthz', timeout=3); break
    except Exception:
        time.sleep(1)

LOG = open(os.path.join(OUT, 'run.log'), 'w')
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()

SEM = """()=>{const p=document.querySelector('flt-semantics-placeholder'); if(p) p.click();
if(!document.getElementById('ltrfix')){const s=document.createElement('style');s.id='ltrfix';s.textContent='flt-semantics-host, flt-semantics-host *{direction:ltr !important}';document.head.appendChild(s);}
const W=innerWidth;return [...document.querySelectorAll('flt-semantics [aria-label], flt-semantics[role], flt-semantics input, flt-semantics textarea')].map(e=>{const r=e.getBoundingClientRect();
return {l:(e.getAttribute('aria-label')||e.textContent||'').replace(/\\n/g,' / ').trim(),role:e.getAttribute('role')||e.tagName,x:Math.round(r.x+r.width/2-W),y:Math.round(r.y+r.height/2),w:Math.round(r.width),h:Math.round(r.height)}})
.filter(o=>o.w>0&&o.l&&o.x>=0&&o.x<=W&&o.y>=0&&o.y<=innerHeight)}"""

ev = []; last = {}; n = [0]; pages = {}

def snap(r):
    n[0] += 1; name = f's{n[0]:04d}_{r}.png'
    try: pages[r].screenshot(path=os.path.join(OUT, name), timeout=45000)
    except Exception as e: log('snap fail', r, e); return last.get(r)
    last[r] = name; return name

def refresh(rs=ROLES):
    for r in rs: snap(r)

state = lambda: dict(last)

def els(r):
    try: return pages[r].evaluate(SEM)
    except Exception as e: log('sem fail', r, e); return []

def find(r, texts, timeout=40):
    texts = [texts] if isinstance(texts, str) else texts
    end = time.time() + timeout
    while time.time() < end:
        es = els(r)
        for t in texts:
            m = sorted([e for e in es if t in e['l']], key=lambda e: (e['role'] not in ('button', 'tab', 'INPUT', 'TEXTAREA'), len(e['l'])))
            if m: return m[0]
        time.sleep(1)
    log('NOT FOUND', r, texts, '| seen:', [e['l'][:40] for e in els(r)][:30])
    raise LookupError(f'{r}: {texts}')

def press(r, x, y):
    pg = pages[r]; pg.mouse.move(x, y); pg.mouse.down(); pg.wait_for_timeout(140); pg.mouse.up()

def tap(r, texts, cap, timeout=40, settle=2.5):
    e = find(r, texts, timeout)
    snap(r); before = state()
    press(r, e['x'], e['y']); log('tap', r, e['l'][:50])
    time.sleep(settle); refresh()
    ev.append({'t': 'tap', 'r': r, 'x': e['x'], 'y': e['y'], 'cap': cap, 'before': before, 'after': state()})

def typ(r, text, cap):
    before = state(); frames = []
    for i, ch in enumerate(text):
        pages[r].keyboard.type(ch)
        if i % 3 == 2 or i == len(text) - 1:
            time.sleep(0.2); frames.append(snap(r))
    ev.append({'t': 'type', 'r': r, 'cap': cap, 'text': text, 'before': before, 'frames': frames, 'after': state()})

def key(r, k, cap):
    before = state(); pages[r].keyboard.press(k); time.sleep(2.5); refresh()
    ev.append({'t': 'key', 'r': r, 'cap': cap, 'before': before, 'after': state()})

def see(r, texts, cap, timeout=60):
    try: find(r, texts, timeout)
    except LookupError: pass
    time.sleep(1); refresh()
    ev.append({'t': 'see', 'r': r, 'cap': cap, 'after': state()})

def skip(cap, big, r, texts, timeout):
    t0 = time.time()
    try: find(r, texts, timeout)
    except LookupError: pass
    mins = max(1, round((time.time() - t0) / 60))
    time.sleep(1); refresh()
    ev.append({'t': 'skip', 'r': r, 'cap': cap, 'big': big.replace('{m}', 'دقيقة' if mins == 1 else 'دقيقتين' if mins == 2 else f'{mins} دقائق'), 'after': state()})

def maybe(r, texts, cap, timeout=6):
    try: tap(r, texts, cap, timeout)
    except LookupError: pass

def step(fn, *a, **k):
    try: fn(*a, **k); return True
    except Exception as e: log('STEP FAILED', fn.__name__, a[:2], e); return False


with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    for r in ROLES:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, geolocation=LOC, permissions=['geolocation'], locale='ar-SA', timezone_id='Asia/Riyadh')
        ctx.add_cookies([{'name': 'dl_preview', 'value': PC, 'domain': f'{r}.localhost', 'path': '/'}])
        pg = ctx.new_page(); pages[r] = pg
        pg.goto(f'http://{r}.localhost:{PORT}/lab5/{SEC}/{r}', wait_until='commit')
        pg.wait_for_timeout(3000)
        # لا نافذة موافقة التصوير في الفيديو
        pg.evaluate("async()=>{const t=JSON.parse(localStorage.getItem('flutter.token'));await fetch('/api/me/rec',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t},body:JSON.stringify({on:false})})}")
        pg.reload(wait_until='commit')
    time.sleep(35)
    for r in ROLES: els(r)
    time.sleep(3); refresh()
    ev.append({'t': 'intro', 'cap': 'خمسة جوالات حقيقية للتطبيق، كل جوال بدور', 'after': state()})

    try:
        # ١. الفني يفتح الاستقبال
        if not step(tap, 'worker', ['اتصل الآن'], 'الفني يفتح استقبال الطلبات'):
            step(tap, 'worker', ['متصل'], 'الفني يفتح استقبال الطلبات')
        # ٢. العميل يطلب سبّاكاً
        step(tap, 'customer', ['سباكة'], 'العميل يختار المهنة: سباكة')
        step(tap, 'customer', ['اكتب المشكلة'], 'يضغط خانة المشكلة ليكتب')
        step(typ, 'customer', 'تسريب ماء تحت المغسلة', 'يكتب المشكلة بلوحة المفاتيح')
        step(key, 'customer', 'Enter', 'يضغط إرسال في لوحة المفاتيح')
        if not step(tap, 'customer', ['إرسال'], 'يؤكد إرسال الطلب لفنيي السباكة القريبين', 10):
            step(tap, 'customer', ['سباكة'], 'يختار المهنة', 5); step(tap, 'customer', ['أرسل لفنيي'], 'يرسل الطلب')
        # ٣. الفني يقدّم عرضه
        step(see, 'worker', ['عرضي', 'طلب جديد'], 'يصل الطلب للفني فوراً: «طلب جديد»', 60)
        if not step(tap, 'worker', ['عرضي'], 'الفني يضغط «عرضي» ليقدّم عرضه', 20):
            step(tap, 'worker', ['التالي لك'], 'الفني يفتح الطلب', 10)
        step(tap, 'worker', ['30'], 'يختار: أصل خلال 30 دقيقة', 20)
        if not step(tap, 'worker', ['بسعري'], 'يرسل العرض بسعره', 6):
            step(tap, 'worker', ['100 ريال'], 'يختار السعر: 100 ريال', 10)
            step(tap, 'worker', ['أرسل:'], 'يرسل العرض', 10)
        # ٤. العميل يختار الفني
        step(see, 'customer', ['اختيار', 'وصلك عرض'], 'يصل العرض للعميل: السعر وموعد الوصول وتقييم الفني', 60)
        step(tap, 'customer', ['اختيار'], 'العميل يضغط «اختيار»', 30)
        maybe('customer', ['نعم', 'تأكيد'], 'يؤكد اختياره')
        step(see, 'worker', ['في الطريق', 'وصلت', 'تم اختيارك'], 'الفني يُبلَّغ: اختارك العميل، توجّه إليه', 40)
        # ٥. الفني لا يتحرك: تبدأ الملاحقة
        step(skip, 'الفني قبل الطلب ولم يضغط «في الطريق»', 'مرّت {m} والفني لم يتحرك', 'worker', ['لا أستطيع', 'سأتأخر'], 240)
        step(see, 'worker', ['لا أستطيع'], 'تبدأ الملاحقة عند الفني: «العميل ينتظرك» بثلاثة أزرار', 10)
        step(skip, 'الفني تجاهل التنبيه، فينتقل الطلب لمحله', 'مرّت {m} والفني لم يرد', 'shop', ['ليس عندي فني'], 240)
        step(see, 'shop', ['ليس عندي فني'], 'يصل للمحل: «أرسل فنياً من فريقك»', 10)
        step(tap, 'shop', ['ليس عندي فني'], 'صاحب المحل: «ليس عندي فني»', 20)
        maybe('shop', ['نعم'], 'يؤكد، فيُرفع الطلب لمشرف الحي')
        step(see, 'area', ['لا يوجد محل', 'طلب متعثر'], 'يصل لمشرف الحي فوراً: «أرسله لمحل آخر»', 90)
        step(tap, 'area', ['لا يوجد محل'], 'المشرف: «لا يوجد محل»', 30)
        maybe('area', ['نعم'], 'يؤكد، فيُرفع الطلب للمالك')
        step(see, 'owner', ['أغلق الطلب', 'طلب متعثر'], 'يصل للمالك: اختر مشرفاً آخر، أو أغلق واعتذر', 90)
        step(tap, 'owner', ['أغلق الطلب'], 'المالك يغلق الطلب ويعتذر للعميل', 30)
        maybe('owner', ['نعم'], 'يؤكد الإغلاق')
        time.sleep(6)
        step(see, 'customer', ['أُغلق', 'نعتذر', 'اطلب'], 'العميل يُبلَّغ بالإغلاق والاعتذار', 30)
    except Exception:
        log(traceback.format_exc())
    refresh()
    ev.append({'t': 'end', 'cap': 'انتهى السيناريو: من الطلب حتى الإغلاق، كل درجة تبحث عن بديل لمن تحتها', 'after': state()})
    json.dump(ev, open(os.path.join(OUT, 'events.json'), 'w'), ensure_ascii=False, indent=1)
    b.close()
srv.terminate()
log('events', len(ev))
