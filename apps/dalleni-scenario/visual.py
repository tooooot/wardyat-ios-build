#!/usr/bin/env python3
# اختبار بصري بالإصبع: يشغّل صفحة «الجوالات الخمسة» نفسها (زرّ السيناريو بإصبعه ولوحة مفاتيحه) على خادم معزول ببيانات وهمية.
# يلتقط لقطة عند كل خطوة، ثم يتحقق من حالة الطلب في قاعدة البيانات. يفشل إن لم يكتمل السيناريو أو خالفت الحالة المتوقعة.
# الاستعمال: python3 visual.py <مجلد الخادم> <مجلد الإخراج> <السيناريو>
import json, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

SERVER = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); SCN = sys.argv[3]
PORT = 8080; SEC = 'a' * 24; PREV = 'scn-prev'; DOM = os.environ.get('LAB_DOM', 'lab.test')
MAXS = {'msgtab': 2700, 'mega': 19000, 'mega2': 19000, 'mega3': 19000, 'tour': 1500, 'cycle': 1500, 'buttons': 3300, 'crowd': 800, 'rmsup': 500, 'complaint': 900, 'team': 600, 'autoack': 1100, 'settle': 1100, 'money': 1300, 'rteam': 360, 'rworker': 300, 'rshop': 300, 'rshopw': 300, 'full': 700, 'low': 700, 'chase': 900, 'cancel': 400, 'nofind': 900, 'big': 6000}
if SCN == 'bundled':
    os.execvp(sys.executable, [sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bundled_proof.py'), SERVER, OUT])
os.makedirs(OUT, exist_ok=True)
DB = os.path.join(OUT, '..', 'vis-db'); os.makedirs(DB, exist_ok=True)
json.dump({'users': {}, 'sessions': {}, 'workers': {}, 'shops': {}, 'partners': {}, 'requests': {}, 'referrals': {}, 'otps': {}, 'outbox': [], 'seq': 0,
           'ledger': [], 'invites': {}, 'audit': [], 'staff': {}, 'districts': {'d1': {'id': 'd1', 'name': 'الفيصلية', 'lat': 21.545, 'lng': 39.172}}},
          open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)
open(os.path.join(DB, 'lab5_secret'), 'w').write(SEC)
if SCN == 'build':   # فريق الفني: ثلاث دعوات بمراحل مختلفة (جوالات وهمية)
    import time
    _d = json.load(open(os.path.join(DB, 'db.json')))
    _d['workers']['wlab1'] = {'id': 'wlab1', 'name': 'فني تجربة', 'phone': '966500009962', 'craft': 'plumbing', 'jobs': 3, 'rating': 4.7, 'ratingCount': 5}
    _d['lab5'] = {'users': {}, 'tokens': {}, 'workerId': 'wlab1'}
    _n = int(time.time() * 1000); _by = {'type': 'worker', 'id': 'wlab1', 'name': 'فني تجربة'}
    for _i, (_nm, _st) in enumerate([('محمد الغامدي', 'linked'), ('سعيد العتيبي', 'msg'), ('فهد الشهري', 'new'), ('ياسر الزهراني', 'new')]):
        _v = {'id': 'vb%d' % _i, 'token': 'tok%d' % _i, 'type': 'worker', 'name': _nm, 'phone': '96650020%04d' % _i, 'by': _by, 'createdAt': _n - 86400000, 'expiresAt': _n + 86400000 * 7, 'shopPartnerId': 'x', 'recruitedBy': 'wlab1'}
        if _st != 'new': _v['sentAt'] = _n - 3600000
        if _st == 'linked': _v.update({'boundAt': _n - 1800000, 'doneAt': _n - 1700000, 'msgs': {'video': _n - 3000000}})
        _d['invites']['vb%d' % _i] = _v
    json.dump(_d, open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)
if SCN == 'grow':   # فريق المحل: دعوات فنيين بمراحل مختلفة (جوالات وهمية)
    import time
    _d = json.load(open(os.path.join(DB, 'db.json')))
    _d['partners']['plab1'] = {'id': 'plab1', 'name': 'محل تجربة', 'phone': '966500009961', 'type': 'shop', 'area': 'حي التجربة', 'code': 'LABX', 'token': 'ab' * 16, 'createdAt': int(time.time() * 1000), 'status': 'active', 'test': True}
    _d['lab5'] = {'users': {}, 'tokens': {}, 'partnerId': 'plab1'}
    _n = int(time.time() * 1000); _by = {'type': 'shop', 'id': 'plab1', 'name': 'محل تجربة'}
    for _i, (_nm, _st) in enumerate([('خالد الدوسري', 'linked'), ('بلال أحمد', 'msg'), ('رامي عبدالله', 'new'), ('سلطان الشمري', 'new')]):
        _v = {'id': 'vg%d' % _i, 'token': 'tg%d' % _i, 'type': 'worker', 'name': _nm, 'phone': '96650030%04d' % _i, 'by': _by, 'createdAt': _n - 86400000, 'expiresAt': _n + 86400000 * 7, 'shopPartnerId': 'plab1'}
        if _st != 'new': _v['sentAt'] = _n - 3600000
        if _st == 'linked': _v.update({'boundAt': _n - 1800000, 'doneAt': _n - 1700000, 'msgs': {'video': _n - 3000000}})
        _d['invites']['vg%d' % _i] = _v
    json.dump(_d, open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)
if SCN == 'camp':   # بيانات تجربة للحملة: حي المنتزهات بمشرف وثلاثون محلاً وهمياً (جوالات وهمية، لا إرسال)
    import hashlib, time
    _d = json.load(open(os.path.join(DB, 'db.json')))
    _d['districts']['dy1o47h'] = {'id': 'dy1o47h', 'name': 'المنتزهات', 'lat': 21.7, 'lng': 39.12}
    _names = {'ac': 'تكييف', 'plumbing': 'سباكة', 'electric': 'كهرباء', 'paint': 'دهان', 'carpentry': 'نجارة'}
    _i = 0
    for _c, _n in _names.items():
        for _k in range(1, 8):
            _i += 1; _id = 'sh%03d' % _i
            _d['shops'][_id] = {'id': _id, 'name': 'مؤسسة %s %d (تجربة)' % (_n, _k), 'phone': '96650010%04d' % _i, 'craft': _c, 'status': 'cold', 'source': 'places', 'lat': 21.7 + _k * 0.002, 'lng': 39.12, 'rating': 4.5, 'ratingCount': 20 + _k}
    _e = 'lab-sup@dalleni.invalid'
    _d['staff'][hashlib.sha256(('email:' + _e).encode()).hexdigest()] = {'name': 'مشرف المنتزهات (تجربة)', 'role': 'area', 'email': _e, 'at': int(time.time() * 1000), 'districts': ['dy1o47h']}
    json.dump(_d, open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)

env = dict(os.environ, DB_FILE=os.path.join(DB, 'db.json'), ADMIN_KEY='scn-key', APP_PREVIEW_KEY=PREV, AUTH_SECRET='scn', BASE_URL=f'http://127.0.0.1:{PORT}',
           PORT=str(PORT), DEV_OTP='1', EXPANSION='0', SECRETARY='0', LAB5_ALL='1', LAB5_LOCAL=f'{DOM}:{PORT}')
srv = subprocess.Popen(['node', 'server.js'], cwd=SERVER, env=env, stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
for _ in range(60):
    try:
        urllib.request.urlopen(f'http://127.0.0.1:{PORT}/healthz', timeout=3); break
    except Exception:
        time.sleep(1)
LOG = open(os.path.join(OUT, 'run.log'), 'w')
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()

LIVE = os.environ.get('LIVE_URL'); LTOK = os.environ.get('LIVE_TOKEN')
def push(pg, cap, done=''):   # بثّ لقطة إلى صفحة المشاهدة (لا يوقف الاختبار إن فشل)
    if not (LIVE and LTOK): return
    try:
        import urllib.parse
        jpg = pg.screenshot(type='jpeg', quality=55, timeout=8000)
        q = urllib.parse.urlencode({'scn': SCN, 'cap': cap[:180], 'done': done})
        urllib.request.urlopen(urllib.request.Request(f'{LIVE}/lab5live/{LTOK}/frame?{q}', data=jpg, method='POST', headers={'content-type': 'image/jpeg', 'user-agent': 'Mozilla/5.0 lab5-live'}), timeout=8)
    except Exception as e:
        log('live fail', str(e)[:100])

def lab_request():
    d = json.load(open(os.path.join(DB, 'db.json')))
    c = (d.get('lab5') or {}).get('users', {}).get('customer')
    rs = sorted([r for r in d.get('requests', {}).values() if r.get('customerId') == c], key=lambda r: r.get('createdAt', 0))
    return rs[-1] if rs else None

def lab_invites():
    d = json.load(open(os.path.join(DB, 'db.json')))
    inv = (d.get('network') or {}).get('invites') or d.get('invites') or {}
    return [v for v in inv.values() if '(تجربة)' in str(v.get('name', ''))]

ok = False; why = ''; c = ''
t0 = time.time(); n = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=[f'--host-resolver-rules=MAP *.{DOM} 127.0.0.1', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        _T0 = time.time()
        ctx = b.new_context(viewport={'width': 1366, 'height': 768}, device_scale_factor=(3 if SCN in ('tour', 'buttons', 'cycle', 'pgroups', 'teamcards', 'pgshop', 'pgcust') else 1), **({'record_video_dir': os.path.join(OUT, 'rec'), 'record_video_size': {'width': 1366, 'height': 768}} if os.environ.get('REC') else {}))
        pg = ctx.new_page()
        pg.on('dialog', lambda d: d.accept())
        pg.on('console', lambda m: LOG.write('console: ' + m.text[:200] + '\n') if m.type == 'error' else None)
        pg.goto(f'http://moallem.{DOM}:{PORT}/lab5/{SEC}' + ('?shell=3' if os.environ.get('SHELL3') else ''), wait_until='commit', timeout=90000)
        pg.wait_for_selector(f'[data-sc={SCN}]', timeout=90000)
        pg.wait_for_timeout(20000)
        try: pg.select_option('#mode', 'auto'); pg.select_option('#spd', os.environ.get('SPD', '.3'))
        except Exception: pass
        pg.click(f'[data-sc={SCN}]')
        # للفيديو: تختفي أزرار كل السيناريوهات ويبقى اسم السيناريو الحالي وحده، فتكبر الجوالات
        _CUT = max(0.0, time.time() - _T0 + 0.6)
        pg.evaluate("(sc)=>{var b=document.querySelector('[data-sc='+sc+']');var t=b?b.textContent:sc;var h=document.querySelector('header h1');if(h){h.textContent=t;h.style.fontSize='20px'}var p=document.querySelector('header p');if(p)p.remove();var tl=document.querySelector('.tools');if(tl){tl.querySelectorAll('button.play').forEach(function(x){if(x!==b)x.style.display='none'});if(b)b.style.display='none';var sel=tl.querySelectorAll('select,span');sel.forEach(function(x){x.style.display='none'})}window.dispatchEvent(new Event('resize'))}", SCN)
        last = ''; t0 = time.time()
        while time.time() - t0 < MAXS.get(SCN, 700):
            c = pg.inner_text('#cap').replace('\n', ' ')
            if c != last:
                pg.wait_for_timeout(1200); n += 1
                if SCN in ('tour', 'buttons', 'cycle', 'pgroups', 'teamcards', 'pgshop', 'pgcust'):   # لقطة بدقة كاملة للجوال العامل وحده (JPEG لتوفير القرص)
                    try:
                        act = pg.evaluate("document.body.dataset.act||''")
                        box = pg.evaluate("(function(r){var e=document.getElementById('f-'+r);if(!e)return null;var b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})('" + act + "')") if act else None
                        pg.screenshot(path=os.path.join(OUT, f's{n:03d}.jpg'), type='jpeg', quality=82, **({'clip': box} if box else {}))
                    except Exception as _e:
                        pg.screenshot(path=os.path.join(OUT, f's{n:03d}.png'))
                else:
                    pg.screenshot(path=os.path.join(OUT, f's{n:03d}.png'))
                log(int(time.time() - t0), c); last = c
            push(pg, c)
            if 'توقف' in c: why = c; break
            if 'انتهى السيناريو' in c: ok = True; break
            pg.wait_for_timeout(1500)
        if SCN == 'buttons':
            try:
                for _l in pg.evaluate("window.__PROBES||[]"): log('زر', _l)
                log('ميتة', ' | '.join(pg.evaluate("window.__DEAD||[]")) or 'لا شيء')
            except Exception as _e:
                log('تعذّر قراءة نتائج الأزرار', repr(_e)[:80])
        if not ok and not why: why = 'انتهت المهلة'
        pg.screenshot(path=os.path.join(OUT, 'final.png'), scale='css')
        push(pg, c, 'ok' if ok else 'fail ' + why[:60])
        video = pg.video
        if video: pg.wait_for_timeout(4000)
        ctx.close()
        if video:   # تسجيل متصل بلا قص ← mp4 يفتح على الجوال
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', '%.1f' % (globals().get('_CUT', 0) if False else _CUT), '-i', video.path(), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', os.path.join(OUT, 'full.mp4')], timeout=900)
        b.close()
except Exception as e:
    why = f'استثناء: {e}'
if SCN == 'dm':
    import urllib.request
    time.sleep(1)
    d = json.load(open(os.path.join(DB, 'db.json')))
    for role, tok in ((d.get('lab5') or {}).get('tokens') or {}).items():
        try:
            rq = urllib.request.Request(f'http://127.0.0.1:{PORT}/api/me/inbox', headers={'Authorization': 'Bearer ' + tok})
            j = json.load(urllib.request.urlopen(rq, timeout=10))
            log('صندوق', role, [(i.get('kind'), (i.get('title') or '')[:20], len(i.get('dms') or [])) for i in j.get('items', [])])
        except Exception as e:
            log('صندوق', role, 'خطأ', repr(e)[:80])
if os.environ.get('KEEP_FILE'):   # أبقِ الخادم المعزول حيّاً بعد السيناريو ليدخله تطبيق المحاكي بالبيانات الناتجة
    try: _h = urllib.request.urlopen(f'http://127.0.0.1:{PORT}/healthz', timeout=5).status
    except Exception as _e: _h = repr(_e)[:80]
    print('KEEP: srv.poll=', srv.poll(), 'healthz=', _h, flush=True)
    open(os.environ['KEEP_FILE'] + '.ready', 'w').write('1' if ok else '0')
    for _ in range(2400):
        if os.path.exists(os.environ['KEEP_FILE'] + '.done'): break
        time.sleep(1)
srv.terminate()
# عدد خطوات المستخدم لكل دور (من سجل الصفحة): ضغطة/كتابة/مفتاح. «see» و«wait» ليستا خطوات مستخدم
def steps():
    f = os.path.join(DB, 'lab5_runs.log'); per = {}
    try:
        rows = [json.loads(l.split(' {', 1)[1].join(['{', ''])) for l in open(f, encoding='utf-8') if ' {' in l]
    except Exception as e:
        log('steps log fail', e); return {}
    seq = []
    for o in rows:
        if o.get('skip'):
            for i in range(len(seq) - 1, -1, -1):
                if seq[i].get('r') == o.get('r') and seq[i].get('k') == 'tap': seq.pop(i); break
        elif o.get('k'): seq.append(o)
    for o in seq:
        d = per.setdefault(o['r'], {'tap': 0, 'type': 0, 'key': 0, 'see': 0, 'wait': 0}); d[o['k']] = d.get(o['k'], 0) + 1
    return per
ST = steps()
for r, d in ST.items(): log('خطوات', r, 'ضغطات', d['tap'], 'كتابة', d['type'], 'مفاتيح', d['key'], '| مشاهدة', d['see'], 'انتظار', d['wait'])
log('مجموع خطوات المستخدم:', sum(d['tap'] + d['type'] + d['key'] for d in ST.values()))
json.dump(ST, open(os.path.join(OUT, 'steps.json'), 'w'), ensure_ascii=False)
# التحقق من حالة الطلب
r = lab_request() or {}
st = r.get('status'); rating = (r.get('review') or {}).get('workerRating')
log('الطلب:', st, 'تقييم:', rating, 'ملاحقة:', json.dumps(r.get('chase') or {}, ensure_ascii=False)[:160])
exp = {'full': st == 'done' and rating == 5, 'low': st == 'done' and rating == 1, 'cancel': st == 'cancelled',
       'chase': st in ('cancelled', 'closed') or bool((r.get('chase') or {}).get('closedAt')), 'nofind': st in ('waiting', 'searching', 'open')}
if SCN in ('rteam', 'rworker', 'rshop', 'rshopw'):
    iv = lab_invites(); log('دعوات التوظيف:', [(v.get('type'), v.get('name'), bool(v.get('openedAt'))) for v in iv])
    want = {'rteam': 'shop', 'rworker': 'shop', 'rshop': 'shop', 'rshopw': 'worker'}[SCN]
    exp[SCN] = any(v.get('type') == want and (SCN != 'rteam' or v.get('openedAt')) for v in iv)
    if ok and not exp[SCN]: ok = False; why = 'لم تُنشأ الدعوة المطلوبة في قاعدة البيانات'
if SCN == 'revisit':
    d = json.load(open(os.path.join(DB, 'db.json')))
    ts = [t for t in (d.get('tickets') or {}).values() if (t.get('revisit') or t.get('status') == 'resolved')] if isinstance(d.get('tickets'), dict) else []
    log('زيارة أخرى: بلاغات', [(t.get('status'), (t.get('revisit') or {}).get('label')) for t in ts])
    exp['revisit'] = bool(ts) and all(t.get('status') == 'resolved' and (t.get('revisit') or {}).get('at', 0) > 0 for t in ts)
    if ok and not exp['revisit']: ok = False; why = 'لم يُسجَّل موعد الزيارة الأخرى على البلاغ في قاعدة البيانات'
if SCN == 'warranty':
    d = json.load(open(os.path.join(DB, 'db.json')))
    js = [x for x in d['requests'].values() if x.get('warrantyOf') and x.get('warrantyKind') == 'same']; org = d['requests'].get(js[0]['warrantyOf']) if js else {}
    log('زيارة الضمان:', [(x.get('status'), x.get('warrantyKind'), bool(x.get('report')), [e.get('text', '')[:40] for e in x.get('events', [])]) for x in js])
    exp['warranty'] = len(js) == 1 and js[0].get('warrantyKind') == 'same' and js[0].get('assignedWorkerId') == (org or {}).get('assignedWorkerId') and any('حان موعد' in e.get('text', '') for e in js[0].get('events', [])) and any('أكّد العميل أنه بالانتظار' in e.get('text', '') for e in js[0].get('events', [])) and any('اقترح المحل مواعيد' in e.get('text', '') for e in js[0].get('events', [])) and any('اخترتَ موعد' in e.get('text', '') for e in js[0].get('events', []))
    tk = [t for t in (d.get('tickets') or {}).values() if t.get('requestId') == (org or {}).get('id') or t.get('requestId') == (js[0] if js else {}).get('warrantyOf')]
    log('بلاغات الصور:', [(t.get('photoAsk') and 1, len(t.get('photoSent') or [])) for t in tk])
    try:
        _js = "const cf=require('./lib/casefile');const st=require('./lib/store');st.load();const d=st.data();const root=Object.values(d.requests).find(r=>!r.warrantyOf&&Object.values(d.tickets||{}).some(t=>t.requestId===r.id));const c=cf.open({id:'x'},root.id,{who:{role:'owner'}});const v=cf.view(c);console.log(JSON.stringify((v.items||[]).map(i=>String(i.text||'')))); process.exit(0)"
        _o = subprocess.run(['node', '-e', _js], cwd=SERVER, env=env, capture_output=True, text=True, timeout=60)
        _tx = ' | '.join(json.loads(_o.stdout.strip().split('\n')[-1]))
        if not _tx: log('node stderr:', _o.stderr[-300:])
    except Exception as _e:
        _tx = ''; log('تعذر قراءة قروب الطلب:', str(_e)[:200], (_o.stderr[-300:] if '_o' in globals() else ''))
    log('قروب الطلب عند المالك:', _tx[:1500])
    exp['warranty_group'] = all(k in _tx for k in ['السباكة تسرب', 'صورة', 'اقترح المحل مواعيد', 'اخترتَ موعد', 'أكّد العميل أنه بالانتظار', 'وافق العميل على العمل'])
    exp['warranty_photos'] = bool(tk) and any(t.get('photoAsk') and t.get('photoSent') for t in tk) and any('السباكة تسرب' in (m.get('text') or '') for q in d['requests'].values() for m in (q.get('chat') or []))
    exp['warranty_done'] = bool(js) and bool(js[0].get('report')) and js[0].get('status') == 'done' and bool((js[0].get('confirm') or {}).get('solved'))
    if ok and not exp['warranty']: ok = False; why = 'لم تُنشأ زيارة الضمان المجدولة على الطلب نفسه أو لم يحن موعدها'
    elif ok and not exp['warranty_done']: ok = False; why = 'لم يكتمل: تقرير الفني ثم موافقة العميل على العمل'
    elif ok and not exp['warranty_photos']: ok = False; why = 'لم يطلب المحل صوراً أو لم يصوّر العميل أو لم يكتب شكواه'
    elif ok and not exp['warranty_group']: ok = False; why = 'قروب الطلب لا يحوي كل أحداث الضمان من البداية'
if SCN == 'escalate':
    d = json.load(open(os.path.join(DB, 'db.json')))
    tk = list((d.get('tickets') or {}).values()); inv = list((d.get('invites') or {}).values())
    log('تذاكر:', [(t.get('status'), bool(t.get('noSame')), t.get('escalatedBy')) for t in tk])
    log('دعوات:', [((i.get('by') or {}).get('type'), i.get('type'), str(i.get('phone'))[-4:]) for i in inv if 'vb' not in str(i.get('id', '')) and 'vg' not in str(i.get('id', ''))][:12])
    iw = [i for i in inv if str(i.get('phone', '')).endswith(('500000011', '500000012')) and i.get('type') == 'worker']; ish = [i for i in inv if str(i.get('phone', '')).endswith(('500000021', '500000022')) and i.get('type') == 'shop']
    exp['escalate_ticket'] = any(t.get('noSame') and (t.get('status') == 'open_admin' or (t.get('handedTo') or {}).get('type')) for t in tk)
    exp['escalate_invites'] = len(iw) == 2 and len(ish) == 2
    exp['hire_prefill'] = all(i.get('hireCraft') == 'plumbing' and i.get('hireFor') for i in iw + ish)
    ch = {k: [i for i in inv if str(i.get('phone', '')).endswith(e)] for k, e in (('sup', '500000031'), ('shop', '500000041'), ('w', '500000051'))}
    log('سلسلة المالك:', {k: [(i.get('type'), (i.get('by') or {}).get('type'), bool(i.get('doneAt')), bool(i.get('hireFor'))) for i in v] for k, v in ch.items()})
    exp['chain_invited'] = all(len(v) == 1 and v[0].get('doneAt') and v[0].get('hireFor') for v in ch.values()) and ch['sup'][0].get('type') == 'supervisor' and ch['sup'][0].get('by', {}).get('type') == 'owner' and ch['shop'][0].get('by', {}).get('type') == 'supervisor' and ch['w'][0].get('by', {}).get('type') == 'shop'
    hw = [w for w in (d.get('workers') or {}).values() if str(w.get('phone', '')).endswith('500000051')]
    hts = [t for t in tk if (t.get('handedTo') or {}).get('type')]
    log('إحالات:', [(t.get('status'), (t.get('handedTo') or {}).get('type')) for t in tk], 'الفني الجديد:', [w.get('id') for w in hw])
    rr = [q for q in (d.get('requests') or {}).values() if hw and q.get('assignedWorkerId') == hw[0].get('id')]
    log('طلب الفني الجديد:', [(q.get('status'), q.get('warrantyJob')) for q in rr])
    log('كل الطلبات:', [(q.get('id', '')[-4:], q.get('status'), q.get('assignedWorkerId'), bool(q.get('warrantyOf')), bool(q.get('warrantyJob'))) for q in (d.get('requests') or {}).values()][:12], 'العمال:', [(w.get('id'), str(w.get('phone', ''))[-4:]) for w in (d.get('workers') or {}).values()][:10])
    exp['chain_assigned'] = bool(rr) and all(q.get('status') in ('done', 'awaiting_payment') for q in rr)
    if ok and not exp['escalate_ticket']: ok = False; why = 'لم يصل الطلب إلى المالك بعد «ما انحلت» وانتهاء مهلتي المحل والمشرف'
    elif ok and not exp['escalate_invites']: ok = False; why = 'لم تُنشأ دعوتا الفنيين من المحل أو دعوتا المحلين من المشرف'
    elif ok and not exp['hire_prefill']: ok = False; why = 'الدعوات لم تحفظ تخصص الطلب ورقمه من زر «وظّف»'
    elif ok and not exp['chain_invited']: ok = False; why = 'سلسلة التوظيف (المالك ← مشرف ← محل ← فني) لم تكتمل دعواتها وانضمامها في قاعدة البيانات'
    elif ok and not exp['chain_assigned']: ok = False; why = 'الفني الجديد لم يستلم الطلب أو لم يُنجزه بعد الإحالات'
if SCN == 'hirejoin':
    d = json.load(open(os.path.join(DB, 'db.json')))
    inv = [i for i in (d.get('invites') or {}).values() if str(i.get('phone', '')).endswith('500000011') and i.get('type') == 'worker']
    jw = [w for w in (d.get('workers') or {}).values() if str(w.get('phone', '')).endswith('500000011')]
    tk = list((d.get('tickets') or {}).values())
    log('دعوة:', [(i.get('hireCraft'), bool(i.get('hireFor')), bool(i.get('doneAt'))) for i in inv], 'فني منضم:', [(w.get('partnerId') is not None, w.get('verified')) for w in jw])
    exp['hire_prefill'] = bool(inv) and all(i.get('hireCraft') == 'plumbing' and i.get('hireFor') for i in inv)
    exp['joined'] = bool(jw) and all(w.get('partnerId') and w.get('verified') for w in jw) and all(i.get('doneAt') for i in inv)
    if ok and not exp['hire_prefill']: ok = False; why = 'دعوة «وظّف» لم تحفظ التخصص أو رقم الطلب'
    elif ok and not exp['joined']: ok = False; why = 'لم ينضم الفني المدعو إلى فريق المحل في قاعدة البيانات'
if SCN == 'monitor':
    d = json.load(open(os.path.join(DB, 'db.json'))); cm = (d.get('lab5') or {}).get('lastCompare') or {}
    log('مقارنة القروب بين الأدوار:', {k: (len(x) if isinstance(x, list) else x) for k, x in cm.items()})
    exp['same_group'] = len(cm) == 5 and all(isinstance(x, list) and x == cm.get('customer') and len(x) > 5 for x in cm.values())
    if ok and not exp['same_group']: ok = False; why = 'قروب الطلب ليس واحداً عند الأدوار الخمسة (اختلف المحتوى أو لم يُقارَن)'
if SCN == 'comp':
    d = json.load(open(os.path.join(DB, 'db.json')))
    ts = [t for t in (d.get('tickets') or {}).values() if t.get('requestId') == r.get('id')] if isinstance(d.get('tickets'), dict) else []
    log('تعويض: بلاغات', [(t.get('status'), (t.get('compensation') or {}).get('amount'), (t.get('compensation') or {}).get('status')) for t in ts])
    exp['comp'] = bool(ts) and all((t.get('compensation') or {}).get('status') == 'paid' and (t.get('compensation') or {}).get('amount', 0) > 0 for t in ts)
    if ok and not exp['comp']: ok = False; why = 'لم يُصرف التعويض في قاعدة البيانات'
if SCN == 'money':
    d = json.load(open(os.path.join(DB, 'db.json')))
    cs = [c for c in d.get('commissions', []) if c.get('requestId') == r.get('id')]
    ps = [p for p in d.get('payments', []) if p.get('ref') == 'TRX240001']
    lg = [e for e in d.get('ledger', []) if e.get('requestId') == r.get('id')]
    log('مال: عمولات', [(c.get('amount'), c.get('status')) for c in cs], 'حوالات', [(p.get('amount'), p.get('status')) for p in ps], 'قيود', [(e.get('kind') or 'sponsor', e.get('share'), e.get('status')) for e in lg])
    exp['money'] = st == 'done' and bool(cs) and all(c.get('status') == 'paid' and c.get('collectedByShop') and c.get('viaShop') for c in cs) and any((e.get('kind') or 'sponsor') == 'sponsor' and e.get('status') == 'paid' and e.get('ack') == 'self' for e in lg) and any(e.get('kind') == 'supervisor' for e in lg)
    if ok and not exp['money']: ok = False; why = 'لم يحصّل المحل العمولة في قاعدة البيانات: عمولة محصّلة بيد المحل وحصته عنده وقيد المشرف'
if SCN == 'autoack':
    d = json.load(open(os.path.join(DB, 'db.json')))
    lg = [e for e in d.get('ledger', []) if e.get('requestId') == r.get('id')]
    log('استلام تلقائي: قيود', [(e.get('kind') or 'sponsor', e.get('share'), e.get('status'), e.get('ack')) for e in lg])
    sp = [e for e in lg if (e.get('kind') or 'sponsor') == 'sponsor']
    exp['autoack'] = st == 'done' and bool(sp) and all(e.get('status') == 'paid' and e.get('ack') == 'auto' for e in sp)
    if ok and not exp['autoack']: ok = False; why = 'حصة المحل لم تُعتبر واصلة تلقائياً (ack=auto)'
if SCN == 'settle':
    d = json.load(open(os.path.join(DB, 'db.json')))
    lg = [e for e in d.get('ledger', []) if e.get('requestId') == r.get('id')]
    log('تسوية: قيود', [(e.get('kind') or 'sponsor', e.get('share'), e.get('status'), e.get('ack')) for e in lg])
    sp = [e for e in lg if (e.get('kind') or 'sponsor') == 'sponsor']; su = [e for e in lg if e.get('kind') == 'supervisor']
    cs = [c for c in d.get('commissions', []) if c.get('requestId') == r.get('id')]
    exp['settle'] = st == 'done' and bool(cs) and all(c.get('collectedByShop') and c.get('remittedAt') for c in cs) and bool(d.get('remits')) and bool(su) and all(e.get('status') == 'paid' for e in su)
    if ok and not exp['settle']: ok = False; why = 'لم تُسجَّل حوالة المحل الشهرية للمالك ولا صرف حصة المشرف في قاعدة البيانات'
if ok and not exp.get(SCN, True): ok = False; why = f'اكتملت الخطوات لكن حالة الطلب خاطئة: {st}، التقييم {rating}'
log('النتيجة:', 'نجح' if ok else 'فشل: ' + why)
open(os.path.join(OUT, 'RESULT'), 'w').write(('PASS' if ok else 'FAIL ' + why) + '\n')
sys.exit(0 if ok else 1)
